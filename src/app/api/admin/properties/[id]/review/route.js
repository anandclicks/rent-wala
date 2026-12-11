import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { refreshSiteListings } from "@/lib/listed-properties";
import { logActivity } from "@/lib/activity";
import { appUrl, notifyOwner } from "@/lib/brevo";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3, "Write the reason for the owner").max(500) }),
]);

/** Approve a listing (goes live, marked verified) or reject it with a reason the owner sees. */
export async function POST(request, { params }) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");
  const body = parsed.data;

  const listing = await prisma.property.findUnique({ where: { id } });
  if (!listing) return jsonError("Listing not found", 404);

  if (body.action === "approve") {
    const property = await prisma.property.update({
      where: { id },
      data: { status: "PUBLISHED", verified: true, rejectionReason: null },
    });
    await logActivity(admin, "listing.approved", "Property", id, { title: listing.title });
    refreshSiteListings();
    await notifyOwner(
      listing.ownerEmail,
      "Your property has been listed successfully",
      `Good news! Our team has reviewed and approved "${listing.title}". It is now live on Property Rent Wala and tenants can find it.`,
      [["Property", `${listing.title}, ${listing.locality}, ${listing.city}`]],
      appUrl(`/property/${listing.slug}`)
    );
    return jsonOk({ property });
  }

  const property = await prisma.property.update({
    where: { id },
    data: { status: "REJECTED", rejectionReason: body.reason },
  });
  await logActivity(admin, "listing.rejected", "Property", id, { title: listing.title, reason: body.reason });
  if (listing.status === "PUBLISHED") refreshSiteListings();
  await notifyOwner(
    listing.ownerEmail,
    `Changes needed on your listing: ${listing.title}`,
    "Our team could not approve your listing yet. Please fix the point below and save it again from your dashboard.",
    [["Reason", body.reason]]
  );
  return jsonOk({ property });
}
