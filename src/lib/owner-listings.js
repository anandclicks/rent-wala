import { isPlanActive } from "@/lib/plans";

/** Listing fields an owner sees on their dashboard. */
export const OWNER_FIELDS = {
  id: true,
  slug: true,
  title: true,
  city: true,
  locality: true,
  price: true,
  listingType: true,
  category: true,
  images: true,
  status: true,
  plan: true,
  totalRooms: true,
  totalBeds: true,
  availableBeds: true,
  availableRooms: true,
  occupancyUpdatedAt: true,
  planExpiresAt: true,
  planRequestedAt: true,
  rejectionReason: true,
  verified: true,
  createdAt: true,
  updatedAt: true,
};

/** Owners always see their own rooms and beds (total, filled, vacant); only editing them is a paid-plan feature. */
export function ownerView(listing) {
  const { _count, ...rest } = listing;
  const paid = isPlanActive(listing);
  return {
    ...rest,
    planActive: paid,
    leadCount: _count?.inquiries ?? 0,
    availableBeds: listing.availableBeds,
    availableRooms: listing.availableRooms,
    occupancyUpdatedAt: listing.occupancyUpdatedAt,
  };
}
