import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { refreshSiteListings } from "@/lib/listed-properties";
import { appUrl, notifySalesTeam } from "@/lib/brevo";
import { SHARING_LABELS } from "@/data/categories";
import { getSettings } from "@/lib/settings";
import { isPlanActive } from "@/lib/plans";
import { logActivity } from "@/lib/activity";
import { OWNER_FIELDS, ownerView } from "@/lib/owner-listings";

const SHARING = Object.keys(SHARING_LABELS);
const rupees = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

/** The signed-in owner's own listing, or an error response. Owners can only touch their own. */
async function ownListing(id) {
  const user = await getCurrentUser();
  if (!user) return { error: jsonError("Please sign in", 401) };
  const listing = await prisma.property.findUnique({ where: { id } });
  if (!listing || listing.ownerId !== user.id) return { error: jsonError("Listing not found", 404) };
  return { user, listing };
}

const count = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  });
// Existing photos may be external URLs (bulk import); new ones must be the owner's uploads (checked below).
const photoList = z.array(z.string().max(600)).max(10).optional().default([]);

const editSchema = z.object({
  title: z.string().trim().min(3, "Enter the property name").max(120),
  description: z.string().trim().max(3000).optional().default(""),
  price: count,
  totalRooms: count,
  totalBeds: count,
  roomTypes: z
    .array(z.object({ sharing: z.enum(SHARING), rooms: count, price: count }))
    .max(SHARING.length)
    .optional()
    .default([]),
  amenities: z.array(z.string().max(60)).max(40).optional().default([]),
  photos: z
    .object({ building: photoList, rooms: photoList, common: photoList })
    .optional()
    .default({ building: [], rooms: [], common: [] }),
});

/** One listing with the details the edit form needs. */
export async function GET(_request, { params }) {
  const { id } = await params;
  const { listing, error } = await ownListing(id);
  if (error) return error;
  return jsonOk({
    listing: {
      ...ownerView({ ...listing, _count: undefined }),
      description: listing.description || "",
      amenities: listing.amenities,
      roomOptions: listing.roomOptions || [],
      photoSections: listing.photoSections || { building: listing.images, rooms: [], common: [] },
    },
  });
}

/**
 * Edit price, beds, amenities, photos and text. When the "re-approval on edit" setting is on, a
 * live listing goes back to the team for approval; a rejected one is always sent for review again.
 */
export async function PUT(request, { params }) {
  const { id } = await params;
  const { user, listing, error } = await ownListing(id);
  if (error) return error;

  const parsed = editSchema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Please check the details");
  const f = parsed.data;
  const isPg = listing.category === "PG";

  const photos = { building: [...f.photos.building, ...f.photos.rooms, ...f.photos.common].slice(0, 10), rooms: [], common: [] };
  const images = [...photos.building, ...photos.rooms, ...photos.common];
  if (!images.length) return jsonError("Add at least one photo");

  // New photos must be ones this owner uploaded; photos already on the listing are kept as they are.
  const added = images.filter((u) => !listing.images.includes(u));
  if (added.some((u) => !/^\/api\/uploads\/[\w-]+$/.test(u))) return jsonError("Please upload photos from your device");
  const newIds = added.map((u) => u.split("/").pop());
  if (newIds.length) {
    const owned = await prisma.uploadedImage.count({ where: { id: { in: newIds }, ownerId: user.id } });
    if (owned !== new Set(newIds).size) return jsonError("Some photos could not be found. Please upload them again.");
  }

  const data = {
    title: f.title,
    description: f.description || null,
    amenities: f.amenities,
    images,
    photoSections: photos,
  };

  if (isPg) {
    if (!f.totalRooms) return jsonError("Enter the total number of rooms");
    if (!f.totalBeds) return jsonError("Enter the total number of beds");
    if (!f.roomTypes.length || f.roomTypes.some((t) => !t.price)) {
      return jsonError("Enter the rent for at least one sharing type (single, double or triple)");
    }
    const ordered = SHARING.flatMap((s) => f.roomTypes.filter((t) => t.sharing === s));
    const roomOptions = ordered.map((t) => ({
      name: SHARING_LABELS[t.sharing],
      sharing: t.sharing,
      rooms: null,
      beds: null,
      price: t.price,
      image: images[0],
      furniture: [],
    }));
    data.roomOptions = roomOptions;
    data.sharing = roomOptions.map((r) => r.sharing);
    data.totalRooms = f.totalRooms;
    data.totalBeds = f.totalBeds;
    data.price = Math.min(...roomOptions.map((r) => r.price));
    data.highlights = [
      `${data.totalRooms} rooms · ${data.totalBeds} beds`,
      ...listing.highlights.filter((h) => !/ rooms · \d+ beds$/.test(h)),
    ];
    if (listing.availableBeds != null && listing.availableBeds > data.totalBeds) {
      data.availableBeds = data.totalBeds;
    }
  } else {
    if (!f.price) return jsonError("Enter the price");
    data.price = f.price;
  }

  const settings = await getSettings();
  if (listing.status === "REJECTED" || (listing.status === "PUBLISHED" && settings.reApprovalOnEdit)) {
    data.status = "PENDING";
    data.rejectionReason = null;
  }

  const updated = await prisma.property.update({ where: { id }, data, select: OWNER_FIELDS });
  await logActivity(user, "listing.edited", "Property", id, { title: f.title, status: updated.status });
  if (listing.status === "PUBLISHED") refreshSiteListings();

  if (data.status === "PENDING") {
    await notifySalesTeam(
      `Listing edited, needs approval: ${f.title} (${listing.locality}, ${listing.city})`,
      [
        ["Owner", listing.ownerName],
        ["Mobile", listing.ownerMobile],
        ["Price", rupees(data.price)],
      ],
      appUrl("/admin/properties?status=review")
    );
  }

  return jsonOk({ listing: ownerView(updated) });
}

const actionSchema = z.union([
  z.object({ action: z.enum(["request-paid", "delist", "relist"]) }),
  z.object({ action: z.literal("occupancy"), availableBeds: z.coerce.number().int().min(0).max(100000) }),
  // Older clients send { plan: "PAID_REQUESTED" }.
  z.object({ plan: z.literal("PAID_REQUESTED") }).transform(() => ({ action: "request-paid" })),
]);

/** Owner actions: ask for the paid plan, de-list / re-list, update beds still free (paid only). */
export async function PATCH(request, { params }) {
  const { id } = await params;
  const { user, listing, error } = await ownListing(id);
  if (error) return error;

  const parsed = actionSchema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Invalid request");
  const body = parsed.data;

  if (body.action === "request-paid") {
    if (listing.plan !== "FREE") return jsonOk({ plan: listing.plan });
    await prisma.property.update({
      where: { id },
      data: { plan: "PAID_REQUESTED", planRequestedAt: new Date() },
    });
    await logActivity(user, "plan.requested", "Property", id, { title: listing.title });
    const settings = await getSettings();
    await notifySalesTeam(
      `Paid plan requested: ${listing.title} (${listing.locality}, ${listing.city})`,
      [
        ["Owner", listing.ownerName],
        ["Mobile", listing.ownerMobile],
        ["Email", listing.ownerEmail],
        ["Rooms / beds", listing.totalRooms ? `${listing.totalRooms} rooms · ${listing.totalBeds} beds` : ""],
        ["Total PGs owner runs", listing.ownerTotalPgs],
        ["Fee", `${rupees(settings.premiumMonthlyPrice)} per month for this property`],
      ],
      appUrl("/admin/leads")
    );
    return jsonOk({ plan: "PAID_REQUESTED" });
  }

  if (body.action === "delist") {
    if (!["PUBLISHED", "PENDING", "DRAFT"].includes(listing.status)) return jsonError("This listing is not live");
    await prisma.property.update({ where: { id }, data: { status: "DELISTED" } });
    await logActivity(user, "listing.delisted", "Property", id, { title: listing.title });
    if (listing.status === "PUBLISHED") refreshSiteListings();
    return jsonOk({ status: "DELISTED" });
  }

  if (body.action === "relist") {
    if (listing.status !== "DELISTED") return jsonError("This listing is not de-listed");
    // Listings the team already approved go straight back live; others wait for approval.
    const status = listing.verified ? "PUBLISHED" : "PENDING";
    await prisma.property.update({ where: { id }, data: { status } });
    await logActivity(user, "listing.relisted", "Property", id, { title: listing.title, status });
    if (status === "PUBLISHED") refreshSiteListings();
    return jsonOk({ status });
  }

  // Occupancy: locked unless the paid plan is active.
  if (!isPlanActive(listing)) return jsonError("Rooms filled / vacant is part of the paid plan.", 403);
  const settings = await getSettings();
  if (!settings.ownerCanUpdateOccupancy) {
    return jsonError("Our team updates rooms filled / vacant for you. Call us to change it.", 403);
  }
  if (!listing.totalBeds) return jsonError("Add your beds to the listing first");
  if (body.availableBeds > listing.totalBeds) return jsonError(`You have ${listing.totalBeds} beds in total`);
  await prisma.property.update({
    where: { id },
    data: { availableBeds: body.availableBeds, occupancyUpdatedAt: new Date() },
  });
  await logActivity(user, "occupancy.updated", "Property", id, { availableBeds: body.availableBeds });
  return jsonOk({ availableBeds: body.availableBeds });
}

/** Owners can remove their own listing. */
export async function DELETE(_request, { params }) {
  const { id } = await params;
  const { user, listing, error } = await ownListing(id);
  if (error) return error;

  await prisma.property.delete({ where: { id } });
  await logActivity(user, "listing.deleted", "Property", id, { title: listing.title });
  if (listing.status === "PUBLISHED") refreshSiteListings();
  return jsonOk({ message: "Deleted" });
}
