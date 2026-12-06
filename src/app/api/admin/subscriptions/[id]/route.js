import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { logActivity } from "@/lib/activity";

const schema = z.object({ action: z.literal("cancel") });

/** Cancel a subscription. If no other active one covers the listing, it goes back to FREE now. */
export async function PATCH(request, { params }) {
  const staff = await requireStaff("subscriptions:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const { id } = await params;
  if (!schema.safeParse(await parseBody(request)).success) return jsonError("Invalid request");

  const sub = await prisma.subscription.findUnique({ where: { id }, include: { property: { select: { title: true } } } });
  if (!sub) return jsonError("Subscription not found", 404);
  if (sub.status !== "ACTIVE") return jsonError("This subscription is not active");

  await prisma.subscription.update({ where: { id }, data: { status: "CANCELLED" } });
  const other = await prisma.subscription.findFirst({
    where: { propertyId: sub.propertyId, status: "ACTIVE", endsAt: { gt: new Date() } },
    orderBy: { endsAt: "desc" },
  });
  await prisma.property.update({
    where: { id: sub.propertyId },
    data: other ? { plan: "PAID", planExpiresAt: other.endsAt } : { plan: "FREE", planExpiresAt: null },
  });
  await logActivity(staff, "plan.cancelled", "Property", sub.propertyId, { title: sub.property.title });
  return jsonOk({ message: "Cancelled" });
}
