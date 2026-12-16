import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { slugify } from "@/lib/property-utils";
import { refreshSiteListings } from "@/lib/listed-properties";
import { expireLapsedPlans } from "@/lib/plans";
import { logActivity } from "@/lib/activity";

const propertySchema = z.object({
  title: z.string().min(3),
  description: z.string().optional(),
  category: z.enum([
    "APARTMENT",
    "VILLA",
    "INDEPENDENT_HOUSE",
    "BUILDER_FLOOR",
    "PG",
    "COMMERCIAL",
    "LAND",
    "STUDIO",
    "PENTHOUSE",
  ]),
  listingType: z.enum(["RENT", "SELL"]),
  city: z.string().min(2),
  locality: z.string().min(2),
  address: z.string().optional(),
  price: z.number().int().positive(),
  priceLabel: z.string().optional(),
  beds: z.number().int().optional().nullable(),
  baths: z.number().int().optional().nullable(),
  areaSqft: z.number().int().optional().nullable(),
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
  status: z.enum(["DRAFT", "PUBLISHED"]).optional(),
});

// "review" = waiting for approval (owner drafts from before approvals existed count too).
const STATUS_FILTERS = {
  review: { OR: [{ status: "PENDING" }, { status: "DRAFT", ownerName: { not: null } }] },
  PUBLISHED: { status: "PUBLISHED" },
  REJECTED: { status: "REJECTED" },
  DELISTED: { status: "DELISTED" },
  DRAFT: { status: "DRAFT" },
};

// The site's listing type for each DB category, so admin listings match the category filters.
const PROPERTY_TYPE_BY_CATEGORY = {
  APARTMENT: "flat",
  STUDIO: "flat",
  BUILDER_FLOOR: "flat",
  PENTHOUSE: "villa",
  VILLA: "villa",
  INDEPENDENT_HOUSE: "house",
  PG: "coliving",
  COMMERCIAL: "office",
  LAND: "land",
};

export async function GET(request) {
  const staff = await requireStaff("listings:view");
  if (!staff) return jsonError("Unauthorized", 401);

  await expireLapsedPlans();
  const { searchParams } = new URL(request.url);
  const filter = STATUS_FILTERS[searchParams.get("status")] || {};
  const q = searchParams.get("q")?.trim();
  const where = q
    ? {
        AND: [
          filter,
          {
            OR: ["title", "locality", "city", "ownerName", "ownerMobile", "ownerEmail"].map((f) => ({
              [f]: { contains: q, mode: "insensitive" },
            })),
          },
        ],
      }
    : filter;

  const properties = await prisma.property.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { inquiries: true } } },
  });
  return jsonOk({ properties });
}

export async function POST(request) {
  const admin = await requireStaff("listings:add");
  if (!admin) return jsonError("Unauthorized", 401);

  const body = await parseBody(request);
  const parsed = propertySchema.safeParse(body);
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid data");

  const data = parsed.data;
  let slug = slugify(`${data.title}-${data.locality}-${data.city}`);
  const exists = await prisma.property.findUnique({ where: { slug } });
  if (exists) slug = `${slug}-${Date.now()}`;

  const property = await prisma.property.create({
    data: {
      ...data,
      slug,
      // Admin-added listings show on the site like owner-posted ones.
      ownerId: admin.id,
      propertyType: PROPERTY_TYPE_BY_CATEGORY[data.category],
      beds: data.beds ?? null,
      baths: data.baths ?? null,
      areaSqft: data.areaSqft ?? null,
      badges: data.badges || [],
      amenities: data.amenities || [],
      featureTags: data.featureTags || [],
      highlights: data.highlights || [],
      nearbyLocations: data.nearbyLocations || null,
      availability: data.availability || null,
      images: data.images?.length ? data.images : ["https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80"],
      // A Manager's listing waits for approval; Super and Secondary Admin listings go live.
      status: admin.role === "MANAGER" ? "PENDING" : data.status || "PUBLISHED",
    },
  });

  if (property.status === "PUBLISHED") refreshSiteListings();
  await logActivity(admin, "listing.created", "Property", property.id, { title: property.title });
  return jsonOk({ property }, 201);
}
