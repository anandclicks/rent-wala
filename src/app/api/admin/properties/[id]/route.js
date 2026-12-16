import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, requireAdmin, requireStaff } from "@/lib/auth";
import { createApprovalRequest, deleteListing, listingActionMode } from "@/lib/listing-actions";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { refreshSiteListings } from "@/lib/listed-properties";
import { logActivity } from "@/lib/activity";

const updateSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().optional(),
  category: z
    .enum(["APARTMENT", "VILLA", "INDEPENDENT_HOUSE", "BUILDER_FLOOR", "PG", "COMMERCIAL", "LAND", "STUDIO", "PENTHOUSE"])
    .optional(),
  listingType: z.enum(["RENT", "SELL"]).optional(),
  city: z.string().optional(),
  locality: z.string().optional(),
  address: z.string().optional(),
  price: z.number().int().positive().optional(),
  priceLabel: z.string().optional(),
  beds: z.number().int().nullable().optional(),
  baths: z.number().int().nullable().optional(),
  areaSqft: z.number().int().nullable().optional(),
  floor: z.string().optional(),
  totalFloors: z.string().optional(),
  furnishing: z.string().optional(),
  propertyAge: z.string().optional(),
  facing: z.string().optional(),
  suitableFor: z.string().optional(),
  badges: z.array(z.string()).optional(),
  amenities: z.array(z.string()).optional(),
  featureTags: z.array(z.string()).optional(),
  highlights: z.array(z.string()).optional(),
  nearbyLocations: z.any().optional(),
  availability: z.string().optional(),
  images: z.array(z.string()).optional(),
  roomOptions: z.any().optional(),
  featured: z.boolean().optional(),
  verified: z.boolean().optional(),
  status: z.enum(["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "DELISTED"]).optional(),
  // PAID is set only by activating a subscription (payment recorded).
  plan: z.enum(["FREE", "PAID_REQUESTED"]).optional(),
  salesNote: z.string().max(2000).optional(),
  availableBeds: z.number().int().min(0).nullable().optional(),
  availableRooms: z.number().int().min(0).nullable().optional(),
});

// Fields the sales team (owners:edit / subscriptions:edit) may change; everything else is admin-only.
const SALES_FIELDS = new Set(["salesNote", "plan", "availableBeds"]);
// Rooms / beds still empty: Secondary Admin and Super Admin keep these up to date.
const INVENTORY_FIELDS = new Set(["availableBeds", "availableRooms"]);

export async function PUT(request, { params }) {
  const { id } = await params;
  const parsed = updateSchema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid data");
  const data = parsed.data;

  const keys = Object.keys(data);
  const salesOnly = keys.every((k) => SALES_FIELDS.has(k));
  const inventoryOnly = keys.every((k) => INVENTORY_FIELDS.has(k));
  const user = inventoryOnly
    ? await requireStaff("inventory:edit")
    : salesOnly
      ? await requireStaff("owners:edit")
      : await requireAdmin();
  if (!user) return jsonError("Unauthorized", 401);

  const before = await prisma.property.findUnique({ where: { id } });
  if (!before) return jsonError("Listing not found", 404);
  if (data.availableBeds != null && before.totalBeds != null && data.availableBeds > before.totalBeds) {
    return jsonError(`This listing has ${before.totalBeds} beds in total`);
  }
  if (data.availableRooms != null && before.totalRooms != null && data.availableRooms > before.totalRooms) {
    return jsonError(`This listing has ${before.totalRooms} rooms in total`);
  }
  if ("availableBeds" in data || "availableRooms" in data) data.occupancyUpdatedAt = new Date();

  const property = await prisma.property.update({ where: { id }, data });
  await logActivity(user, "listing.updated", "Property", id, {
    title: property.title,
    fields: Object.keys(parsed.data),
    ...(data.status ? { status: `${before.status} → ${data.status}` } : {}),
    ...(data.plan ? { plan: `${before.plan} → ${data.plan}` } : {}),
  });

  if (!salesOnly && !inventoryOnly) refreshSiteListings();
  return jsonOk({ property });
}

export async function DELETE(_request, { params }) {
  const user = await getCurrentUser();
  const mode = user ? listingActionMode(user.role, "DELETE_LISTING") : "none";
  if (mode === "none") return jsonError("Unauthorized", 401);

  const { id } = await params;
  // A Secondary Admin only asks; the Super Admin confirms on the Approvals page.
  if (mode === "request") {
    const r = await createApprovalRequest(user, { action: "DELETE_LISTING", propertyId: id });
    if (r.error) return jsonError(r.error, r.status);
    return jsonOk({ pending: true, message: "Delete request sent to the Super Admin." });
  }

  const result = await deleteListing(user, id);
  if (result.error) return jsonError(result.error, result.status);
  return jsonOk({ message: "Deleted" });
}
