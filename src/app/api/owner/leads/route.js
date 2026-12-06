import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { isPlanActive } from "@/lib/plans";

const hideName = (name) => (name ? `${name.trim()[0]}${"•".repeat(5)}` : "Customer");

/**
 * Enquiries on the signed-in owner's properties, newest first. Paid listings always show the
 * customer's details; free listings show them only when the "free owners see lead details"
 * setting is on (otherwise the owner sees that a lead came in, but not who).
 */
export async function GET() {
  const owner = await requireOwner();
  if (!owner) return jsonError("Please sign in as an owner", 401);

  const settings = await getSettings();
  const leads = await prisma.inquiry.findMany({
    where: { property: { ownerId: owner.id } },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      id: true,
      name: true,
      mobile: true,
      email: true,
      message: true,
      status: true,
      createdAt: true,
      property: { select: { id: true, title: true, slug: true, plan: true, planExpiresAt: true } },
    },
  });

  return jsonOk({
    leads: leads.map((l) => {
      const visible = settings.freeOwnerLeadDetails || isPlanActive(l.property);
      const { plan: _plan, planExpiresAt: _exp, ...property } = l.property;
      return visible
        ? { ...l, property, hidden: false }
        : { ...l, property, name: hideName(l.name), mobile: null, email: null, message: null, hidden: true };
    }),
  });
}
