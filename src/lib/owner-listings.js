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
  occupancyUpdatedAt: true,
  planExpiresAt: true,
  planRequestedAt: true,
  rejectionReason: true,
  verified: true,
  createdAt: true,
  updatedAt: true,
};

/** Occupancy is a paid-plan feature: it is only sent to the owner while the plan is active. */
export function ownerView(listing) {
  const { _count, ...rest } = listing;
  const paid = isPlanActive(listing);
  return {
    ...rest,
    planActive: paid,
    leadCount: _count?.inquiries ?? 0,
    availableBeds: paid ? listing.availableBeds : null,
    occupancyUpdatedAt: paid ? listing.occupancyUpdatedAt : null,
  };
}
