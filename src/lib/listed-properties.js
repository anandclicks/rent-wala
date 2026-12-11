import { cache } from "react";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { registerListedProperties } from "@/data/properties";

const PLACEHOLDER_IMAGE = "/logo-brand-v3.png";

/** The deposit the owner entered; the listing form stores it as a "Security deposit ₹36,000" highlight. */
function depositFromHighlights(highlights = []) {
  for (const h of highlights) {
    const m = /^Security deposit ₹([\d,]+)/.exec(h);
    if (m) return Number(m[1].replace(/,/g, ""));
  }
  return undefined;
}

/** A DB property in the same shape as a scraped listing (see lib/scraped-transform). */
export function toSiteProperty(p) {
  const images = p.images?.length ? p.images : [PLACEHOLDER_IMAGE];
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description || `${p.title} in ${p.locality}, ${p.city}.`,
    category: p.category,
    listingType: p.listingType,
    city: p.city,
    locality: p.locality,
    address: p.address || [p.locality, p.city].filter(Boolean).join(", "),
    price: p.price,
    furnishing: p.furnishing || undefined,
    beds: p.beds ?? undefined,
    baths: p.baths ?? undefined,
    areaSqft: p.areaSqft ?? undefined,
    floor: p.floor || undefined,
    totalFloors: p.totalFloors || undefined,
    propertyAge: p.propertyAge || undefined,
    facing: p.facing || undefined,
    roomType: p.category === "PG" ? (p.sharing.includes("single") ? "private" : "shared") : undefined,
    sharing: p.sharing || [],
    badges: p.badges?.length ? p.badges : p.verified ? ["VERIFIED"] : [],
    amenities: p.amenities || [],
    images,
    featured: p.featured,
    verified: p.verified,
    availability: p.availability || "Ready to Move",
    suitableFor: p.suitableFor || undefined,
    roomOptions: p.roomOptions || undefined,
    highlights: p.highlights || [],
    featureTags: p.featureTags?.length ? p.featureTags : (p.amenities || []).slice(0, 4),
    nearbyLocations: Array.isArray(p.nearbyLocations) ? p.nearbyLocations : [],
    propertyType: p.propertyType || undefined,
    deposit: depositFromHighlights(p.highlights),
    ownerId: p.ownerId || undefined,
    ownerName: p.ownerName || p.owner?.name || undefined,
    ownerVerified: Boolean(p.owner?.ownerVerified),
  };
}

/** Published listings posted by an owner or admin account, newest first. Empty if the DB is down. */
export const getPublishedListings = cache(async () => {
  try {
    const rows = await prisma.property.findMany({
      // Blocked owners' listings stay off the site.
      where: { status: "PUBLISHED", ownerId: { not: null }, owner: { is: { blocked: false } } },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      include: { owner: { select: { name: true, ownerVerified: true } } },
    });
    return rows.map(toSiteProperty);
  } catch (err) {
    console.error("Could not load listed properties", err.message);
    return [];
  }
});

/** Load the published owner listings into the site data used by server components. */
export async function syncListedProperties() {
  const listed = await getPublishedListings();
  registerListedProperties(listed);
  return listed;
}

/** Rebuild every page after a listing is added, published, unpublished or removed. */
export function refreshSiteListings() {
  revalidatePath("/", "layout");
}
