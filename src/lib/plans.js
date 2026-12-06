import { prisma } from "@/lib/db";

export const PLAN_DAYS = 30;
const DAY_MS = 86_400_000;

/** Is the paid plan on this listing active right now? */
export function isPlanActive(listing) {
  return listing?.plan === "PAID" && (!listing.planExpiresAt || new Date(listing.planExpiresAt) > new Date());
}

/** Turn lapsed paid plans back to FREE. Cheap; called by the daily cron and on admin/owner reads. */
export async function expireLapsedPlans() {
  const now = new Date();
  const [properties] = await prisma.$transaction([
    prisma.property.updateMany({
      where: { plan: "PAID", planExpiresAt: { lt: now } },
      data: { plan: "FREE" },
    }),
    prisma.subscription.updateMany({
      where: { status: "ACTIVE", endsAt: { lt: now } },
      data: { status: "EXPIRED" },
    }),
  ]);
  return properties.count;
}

/**
 * Start (or extend) the paid plan on a listing for `months` × 30 days after payment is received,
 * and record the subscription and payment. Returns the subscription.
 */
export async function activatePlan({ property, months, amount, method, reference, actor }) {
  const now = new Date();
  const current = isPlanActive(property) && property.planExpiresAt ? new Date(property.planExpiresAt) : now;
  const startsAt = current > now ? current : now;
  const endsAt = new Date(startsAt.getTime() + months * PLAN_DAYS * DAY_MS);

  return prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.create({
      data: {
        propertyId: property.id,
        ownerId: property.ownerId,
        startsAt,
        endsAt,
        amount,
        createdById: actor?.id,
      },
    });
    if (amount > 0) {
      await tx.payment.create({
        data: {
          kind: "SUBSCRIPTION",
          amount,
          method,
          reference: reference || null,
          subscriptionId: subscription.id,
          propertyId: property.id,
          recordedById: actor?.id,
        },
      });
    }
    await tx.property.update({
      where: { id: property.id },
      data: { plan: "PAID", planExpiresAt: endsAt },
    });
    return subscription;
  });
}
