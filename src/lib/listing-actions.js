import { prisma } from "@/lib/db";
import { refreshSiteListings } from "@/lib/listed-properties";
import { logActivity } from "@/lib/activity";
import { appUrl, notifyOwner, sendListingLiveEmail } from "@/lib/brevo";
import { can, isSuperAdmin } from "@/lib/roles";

/** Approve a listing: it goes live, is marked verified and the owner gets the "your property is live" email. */
export async function approveListing(actor, id) {
  const listing = await prisma.property.findUnique({ where: { id } });
  if (!listing) return { error: "Listing not found", status: 404 };

  const property = await prisma.property.update({
    where: { id },
    data: { status: "PUBLISHED", verified: true, rejectionReason: null },
  });
  await logActivity(actor, "listing.approved", "Property", id, { title: listing.title });
  refreshSiteListings();

  const site = appUrl("") || "https://rent-wala-psi.vercel.app";
  const base = site.replace(/\/$/, "");
  await sendListingLiveEmail({
    to: listing.ownerEmail,
    ownerName: listing.ownerName,
    title: listing.title,
    location: [listing.locality, listing.city].filter(Boolean).join(", "),
    rent: listing.price
      ? `₹${listing.price.toLocaleString("en-IN")}${listing.listingType === "RENT" ? " / month" : ""}${listing.category === "PG" ? " onwards (per bed)" : ""}`
      : "",
    extra: listing.totalRooms && listing.totalBeds ? [["Rooms / beds", `${listing.totalRooms} rooms · ${listing.totalBeds} beds`]] : [],
    listingUrl: `${base}/property/${listing.slug}`,
    dashboardUrl: `${base}/owner`,
  });
  return { property };
}

/** Reject a listing with a reason the owner sees (and gets by email). */
export async function rejectListing(actor, id, reason) {
  const listing = await prisma.property.findUnique({ where: { id } });
  if (!listing) return { error: "Listing not found", status: 404 };

  const property = await prisma.property.update({ where: { id }, data: { status: "REJECTED", rejectionReason: reason } });
  await logActivity(actor, "listing.rejected", "Property", id, { title: listing.title, reason });
  if (listing.status === "PUBLISHED") refreshSiteListings();
  await notifyOwner(
    listing.ownerEmail,
    `Changes needed on your listing: ${listing.title}`,
    "Our team could not approve your listing yet. Please fix the point below and save it again from your dashboard.",
    [["Reason", reason]]
  );
  return { property };
}

/** Delete a listing for good (its leads, visits and bookings go with it). */
export async function deleteListing(actor, id) {
  const property = await prisma.property.delete({ where: { id } }).catch(() => null);
  if (!property) return { error: "Listing not found", status: 404 };
  await logActivity(actor, "listing.deleted", "Property", id, { title: property.title });
  refreshSiteListings();
  return { property };
}

const NEEDS_OK = {
  APPROVE_LISTING: "approve",
  REJECT_LISTING: "reject",
  DELETE_LISTING: "delete",
};

/** Does this role act on listings directly, or only by asking the Super Admin? */
export function listingActionMode(role, action) {
  if (isSuperAdmin(role)) return "direct";
  if (action === "APPROVE_LISTING" || action === "REJECT_LISTING") {
    if (can(role, "listings:review")) return "direct";
    if (can(role, "listings:review_request")) return "request";
  }
  if (action === "DELETE_LISTING" && can(role, "listings:delete_request")) return "request";
  return "none";
}

/** Ask the Super Admin to confirm an action (one open request per listing and action). */
export async function createApprovalRequest(actor, { action, propertyId, reason }) {
  const property = await prisma.property.findUnique({ where: { id: propertyId }, select: { id: true, title: true } });
  if (!property) return { error: "Listing not found", status: 404 };

  const open = await prisma.approvalRequest.findFirst({ where: { propertyId, action, status: "PENDING" } });
  if (open) return { error: `A request to ${NEEDS_OK[action]} this listing is already waiting for the Super Admin.`, status: 409 };

  const request = await prisma.approvalRequest.create({
    data: {
      action,
      propertyId,
      propertyTitle: property.title,
      reason: reason || null,
      requestedById: actor.id,
      requestedByName: actor.name || actor.email,
      requestedByRole: actor.role,
    },
  });
  await logActivity(actor, "approval.requested", "Property", propertyId, { title: property.title, action });
  return { request };
}

/** Super Admin decides a request: approving it carries the action out. */
export async function decideApprovalRequest(admin, id, { decision, note }) {
  const request = await prisma.approvalRequest.findUnique({ where: { id } });
  if (!request) return { error: "Request not found", status: 404 };
  if (request.status !== "PENDING") return { error: "This request was already decided.", status: 409 };

  if (decision === "approve") {
    let result;
    if (request.action === "APPROVE_LISTING") result = await approveListing(admin, request.propertyId);
    else if (request.action === "REJECT_LISTING") result = await rejectListing(admin, request.propertyId, request.reason || "Please review your listing.");
    else if (request.action === "DELETE_LISTING") result = await deleteListing(admin, request.propertyId);
    // The listing may be gone already; the request is closed either way.
    if (result?.error && result.status !== 404) return result;
  }

  const updated = await prisma.approvalRequest.update({
    where: { id },
    data: {
      status: decision === "approve" ? "APPROVED" : "DECLINED",
      decidedById: admin.id,
      decidedByName: admin.name || admin.email,
      decisionNote: note || null,
      decidedAt: new Date(),
    },
  });
  await logActivity(admin, `approval.${decision === "approve" ? "approved" : "declined"}`, "Property", request.propertyId, {
    title: request.propertyTitle,
    action: request.action,
    requestedBy: request.requestedByName,
  });
  return { request: updated };
}
