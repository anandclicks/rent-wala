import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { can } from "@/lib/roles";
import { expireLapsedPlans } from "@/lib/plans";

const sum = (rows) => rows._sum.amount || 0;

/** Numbers for the admin dashboard. Sales executives get their own lead numbers only. */
export async function GET() {
  const staff = await requireStaff("dashboard");
  if (!staff) return jsonError("Unauthorized", 401);

  await expireLapsedPlans();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const allLeads = can(staff.role, "leads:all");
  const leadScope = allLeads ? {} : { assignedToId: staff.id };
  const visitScope = allLeads ? {} : { assignedToId: staff.id };

  const [
    listingsByStatus,
    owners,
    verifiedOwners,
    leadsByStatus,
    newLeadsWeek,
    unassignedLeads,
    paidRows,
    paidRequests,
    upcomingVisits,
    bookings,
    revenueAll,
    revenueMonth,
    commissionAll,
  ] = await Promise.all([
    prisma.property.groupBy({ by: ["status"], where: { ownerId: { not: null } }, _count: true }),
    prisma.user.count({ where: { role: "OWNER" } }),
    prisma.user.count({ where: { role: "OWNER", ownerVerified: true } }),
    prisma.inquiry.groupBy({ by: ["status"], where: leadScope, _count: true }),
    prisma.inquiry.count({ where: { ...leadScope, createdAt: { gte: weekAgo } } }),
    allLeads ? prisma.inquiry.count({ where: { assignedToId: null, status: "NEW" } }) : 0,
    prisma.property.findMany({ where: { plan: "PAID" }, select: { ownerId: true }, distinct: ["ownerId"] }),
    prisma.property.count({ where: { plan: "PAID_REQUESTED" } }),
    prisma.visit.count({ where: { ...visitScope, status: "SCHEDULED", scheduledAt: { gte: today } } }),
    prisma.booking.count({ where: { status: { not: "CANCELLED" } } }),
    prisma.payment.aggregate({ _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { receivedAt: { gte: monthStart } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { kind: "COMMISSION" }, _sum: { amount: true } }),
  ]);

  const listings = Object.fromEntries(listingsByStatus.map((r) => [r.status, r._count]));
  const leads = Object.fromEntries(leadsByStatus.map((r) => [r.status, r._count]));
  const showMoney = can(staff.role, "subscriptions:edit");

  return jsonOk({
    stats: {
      listings: {
        total: Object.values(listings).reduce((a, b) => a + b, 0),
        live: listings.PUBLISHED || 0,
        pending: (listings.PENDING || 0) + (listings.DRAFT || 0),
        rejected: listings.REJECTED || 0,
        delisted: listings.DELISTED || 0,
      },
      owners: { total: owners, verified: verifiedOwners, paid: paidRows.filter((r) => r.ownerId).length },
      paidRequests,
      leads: {
        total: Object.values(leads).reduce((a, b) => a + b, 0),
        byStatus: leads,
        newThisWeek: newLeadsWeek,
        unassigned: unassignedLeads,
      },
      upcomingVisits,
      bookings,
      revenue: showMoney
        ? { total: sum(revenueAll), thisMonth: sum(revenueMonth), commission: sum(commissionAll) }
        : null,
    },
  });
}
