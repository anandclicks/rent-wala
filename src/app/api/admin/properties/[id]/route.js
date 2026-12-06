import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireStaff } from "@/lib/auth";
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
});

// Fields the sales team (owners:edit / subscriptions:edit) may change; everything else is admin-only.
const SALES_FIELDS = new Set(["salesNote", "plan", "availableBeds"]);

export async function PUT(request, { params }) {
  const { id } = await params;
  const parsed = updateSchema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid data");
  const data = parsed.data;

  const salesOnly = Object.keys(data).every((k) => SALES_FIELDS.has(k));
  const user = salesOnly ? await requireStaff("owners:edit") : await requireAdmin();
  if (!user) return jsonError("Unauthorized", 401);

  const before = await prisma.property.findUnique({ where: { id } });
  if (!before) return jsonError("Listing not found", 404);
  if (data.availableBeds != null && before.totalBeds != null && data.availableBeds > before.totalBeds) {
    return jsonError(`This listing has ${before.totalBeds} beds in total`);
  }
  if ("availableBeds" in data) data.occupancyUpdatedAt = new Date();

  const property = await prisma.property.update({ where: { id }, data });
  await logActivity(user, "listing.updated", "Property", id, {
    title: property.title,
    fields: Object.keys(parsed.data),
    ...(data.status ? { status: `${before.status} → ${data.status}` } : {}),
    ...(data.plan ? { plan: `${before.plan} → ${data.plan}` } : {}),
  });

  if (!salesOnly) refreshSiteListings();
  return jsonOk({ property });
}

export async function DELETE(_request, { params }) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const property = await prisma.property.delete({ where: { id } }).catch(() => null);
  if (!property) return jsonError("Listing not found", 404);
  await logActivity(admin, "listing.deleted", "Property", id, { title: property.title });
  refreshSiteListings();
  return jsonOk({ message: "Deleted" });
}
