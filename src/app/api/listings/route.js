import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { slugify } from "@/lib/property-utils";
import { SHARING_LABELS, getCategory, listingFieldsForKey } from "@/data/categories";
import { refreshSiteListings } from "@/lib/listed-properties";
import { appUrl, notifySalesTeam } from "@/lib/brevo";
import { expireLapsedPlans } from "@/lib/plans";
import { OWNER_FIELDS, ownerView } from "@/lib/owner-listings";
import { logActivity } from "@/lib/activity";

const BEDS_BY_BHK = { "1 RK": 0, "1 BHK": 1, "2 BHK": 2, "3 BHK": 3, "4 BHK": 4, "4+ BHK": 5 };
const SHARING = Object.keys(SHARING_LABELS);
const PG_FOR = { Boys: "Boys", Girls: "Girls", "Co-living (Unisex)": "Unisex" };

const text = (max = 200) => z.string().trim().max(max).optional().default("");
const count = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  });
const photoList = z.array(z.string().regex(/^\/api\/uploads\/[\w-]+$/)).max(10).optional().default([]);

const listingSchema = z.object({
  categoryKey: z.string(),
  listingType: z.enum(["rent", "sell"]),
  title: z.string().trim().min(3, "Enter the property name").max(120),
  city: z.string().trim().min(2, "Select the city").max(80),
  locality: z.string().trim().min(2, "Enter the locality / sector").max(120),
  address: z.string().trim().min(5, "Enter the full address").max(500),
  pincode: z.string().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  pgFor: text(40),
  ownerTotalPgs: count,
  totalRooms: count,
  totalBeds: count,
  roomTypes: z
    .array(z.object({ sharing: z.enum(SHARING), rooms: count, price: count }))
    .max(SHARING.length)
    .optional()
    .default([]),
  deposit: count,
  bhk: text(20),
  bathrooms: count,
  carpetArea: count,
  floor: text(20),
  totalFloors: text(20),
  furnishing: text(40),
  propertyAge: text(40),
  facing: text(40),
  price: count,
  maintenance: count,
  amenities: z.array(z.string().max(60)).max(40).optional().default([]),
  description: text(3000),
  photos: z
    .object({ building: photoList, rooms: photoList, common: photoList })
    .optional()
    .default({ building: [], rooms: [], common: [] }),
  mobile: z.union([z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"), z.literal("")]).optional(),
});

const rupees = (n) => `₹${n.toLocaleString("en-IN")}`;

/** The signed-in user's own listings. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return jsonError("Please sign in", 401);

  await expireLapsedPlans();
  const listings = await prisma.property.findMany({
    where: { ownerId: user.id },
    orderBy: { createdAt: "desc" },
    select: { ...OWNER_FIELDS, _count: { select: { inquiries: true } } },
  });
  return jsonOk({ listings: listings.map(ownerView) });
}

/**
 * Post a property as a signed-in owner (free listing). It waits for approval (PENDING) until the
 * team approves it in the admin panel, and the sales team gets an alert. An admin's own listing
 * goes live straight away. A customer account that posts becomes an owner account.
 */
export async function POST(request) {
  const user = await getCurrentUser();
  if (!user) return jsonError("Please sign in to post a property", 401);
  if (!["USER", "OWNER", "ADMIN"].includes(user.role)) {
    return jsonError("Team accounts cannot post properties. Use an owner account.", 403);
  }

  const parsed = listingSchema.safeParse(await parseBody(request));
  if (!parsed.success) {
    return jsonError(parsed.error.issues?.[0]?.message || "Please check the form details");
  }
  const f = parsed.data;

  const fields = listingFieldsForKey(f.categoryKey);
  if (!fields) return jsonError("Choose a property type");
  if (!fields.deals.includes(f.listingType)) return jsonError("Choose rent or sell");
  const isPg = fields.category === "PG";
  const isLand = fields.category === "LAND";

  const mobile = user.mobile || f.mobile;
  if (!mobile) return jsonError("Enter your mobile number");

  // PG: one row per sharing type the owner ticked.
  let roomOptions = null;
  let totalRooms = null;
  let totalBeds = null;
  let price = f.price;
  const highlights = [];
  // One photo list for every type: PG photos are stored in the same single list.
  const photos = { building: [...f.photos.building, ...f.photos.rooms, ...f.photos.common].slice(0, 10), rooms: [], common: [] };
  const images = [...photos.building, ...photos.rooms, ...photos.common];

  if (isPg) {
    if (!PG_FOR[f.pgFor]) return jsonError("Select who the PG is for");
    if (!f.totalRooms) return jsonError("Enter the total number of rooms");
    if (!f.totalBeds) return jsonError("Enter the total number of beds");
    if (!f.roomTypes.length || f.roomTypes.some((t) => !t.price)) {
      return jsonError("Enter the rent for at least one sharing type (single, double or triple)");
    }
    if (!images.length) return jsonError("Add at least one photo of the PG");
    const ordered = SHARING.flatMap((s) => f.roomTypes.filter((t) => t.sharing === s));
    roomOptions = ordered.map((t) => ({
      name: SHARING_LABELS[t.sharing],
      sharing: t.sharing,
      rooms: null,
      beds: null,
      price: t.price,
      image: images[0],
      furniture: [],
    }));
    totalRooms = f.totalRooms;
    totalBeds = f.totalBeds;
    price = Math.min(...roomOptions.map((r) => r.price));
    highlights.push(`${totalRooms} rooms · ${totalBeds} beds`);
  } else {
    if (!price) return jsonError("Enter the price");
    if (!images.length) return jsonError("Add at least one photo");
  }

  if (f.deposit) highlights.push(`Security deposit ${rupees(f.deposit)}`);
  if (f.maintenance) highlights.push(`Maintenance ${rupees(f.maintenance)}/month`);
  highlights.push("Listed directly by the owner");

  // Every photo must be one this user uploaded.
  const imageIds = images.map((u) => u.split("/").pop());
  const owned = await prisma.uploadedImage.count({ where: { id: { in: imageIds }, ownerId: user.id } });
  if (owned !== new Set(imageIds).size) {
    return jsonError("Some photos could not be found. Please upload them again.");
  }

  let slug = slugify(`${f.title}-${f.locality}-${f.city}`);
  if (await prisma.property.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${slug}-${Date.now().toString(36)}`;
  }

  const beds = isPg || isLand ? null : (BEDS_BY_BHK[f.bhk] ?? null);
  const isAdmin = user.role === "ADMIN";

  const property = await prisma.property.create({
    data: {
      slug,
      title: f.title,
      description: f.description || null,
      category: fields.category,
      propertyType: fields.propertyType,
      listingType: f.listingType === "sell" ? "SELL" : "RENT",
      city: f.city,
      locality: f.locality,
      address: f.address,
      pincode: f.pincode,
      price,
      beds,
      baths: f.bathrooms,
      areaSqft: f.carpetArea,
      floor: f.floor || null,
      totalFloors: f.totalFloors || null,
      furnishing: f.furnishing || null,
      propertyAge: f.propertyAge || null,
      facing: f.facing || null,
      sharing: roomOptions ? roomOptions.map((r) => r.sharing) : [],
      suitableFor: isPg ? PG_FOR[f.pgFor] : null,
      roomOptions,
      totalRooms,
      totalBeds,
      ownerTotalPgs: isPg ? f.ownerTotalPgs : null,
      amenities: f.amenities,
      highlights,
      images,
      photoSections: photos,
      ownerId: user.id,
      ownerName: user.name,
      ownerMobile: mobile,
      ownerEmail: user.email,
      verified: isAdmin,
      status: isAdmin ? "PUBLISHED" : "PENDING",
    },
    select: OWNER_FIELDS,
  });

  if (user.role === "USER") {
    await prisma.user.update({ where: { id: user.id }, data: { role: "OWNER" } });
  }
  if (!user.mobile && f.mobile) {
    await prisma.user
      .update({ where: { id: user.id }, data: { mobile: f.mobile } })
      .catch(() => {}); // number already on another account: keep it on the listing only
  }
  await logActivity(user, "listing.created", "Property", property.id, { title: f.title, status: property.status });

  if (property.status === "PUBLISHED") refreshSiteListings();

  await notifySalesTeam(
    `New free listing: ${f.title} (${f.locality}, ${f.city})`,
    [
      ["Owner", user.name],
      ["Mobile", mobile],
      ["Email", user.email],
      ["Type", getCategory(f.categoryKey)?.label],
      ["Address", `${f.address}, ${f.locality}, ${f.city} - ${f.pincode}`],
      ["Total PGs owner runs", f.ownerTotalPgs],
      ["Rooms / beds", totalRooms ? `${totalRooms} rooms · ${totalBeds} beds` : ""],
      ["Rent per bed", roomOptions?.map((r) => `${r.name}: ${rupees(r.price)}`).join(", ")],
      ["Price", rupees(price)],
      ["Amenities", f.amenities.join(", ")],
      ["Photos", images.length],
    ],
    appUrl("/admin/properties?status=review")
  );

  return jsonOk({ listing: ownerView(property) }, 201);
}
