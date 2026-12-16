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
    pendingApprovals,
    inventoryRows,
    bookingRows,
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
    prisma.payment.aggregate({ where: { kind: { not: "RENT" } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { kind: { not: "RENT" }, receivedAt: { gte: monthStart } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { kind: "COMMISSION" }, _sum: { amount: true } }),
    can(staff.role, "approvals:decide") ? prisma.approvalRequest.count({ where: { status: "PENDING" } }) : 0,
    can(staff.role, "inventory:edit")
      ? prisma.property.findMany({
          where: { status: "PUBLISHED", OR: [{ totalBeds: { not: null } }, { totalRooms: { not: null } }] },
          select: { totalRooms: true, totalBeds: true, availableRooms: true, availableBeds: true },
        })
      : [],
    can(staff.role, "earnings:view")
      ? prisma.booking.findMany({
          where: { status: { not: "CANCELLED" } },
          select: { amount: true, payments: { where: { kind: "RENT" }, select: { amount: true } } },
        })
      : [],
  ]);

  const listings = Object.fromEntries(listingsByStatus.map((r) => [r.status, r._count]));
  const leads = Object.fromEntries(leadsByStatus.map((r) => [r.status, r._count]));
  const showMoney = can(staff.role, "subscriptions:edit");
  const inv = can(staff.role, "inventory:edit")
    ? inventoryRows.reduce(
        (t, r) => ({
          totalRooms: t.totalRooms + (r.totalRooms || 0),
          vacantRooms: t.vacantRooms + (r.availableRooms || 0),
          occupiedRooms: t.occupiedRooms + (r.availableRooms != null ? Math.max(0, (r.totalRooms || 0) - r.availableRooms) : 0),
          totalBeds: t.totalBeds + (r.totalBeds || 0),
          vacantBeds: t.vacantBeds + (r.availableBeds || 0),
          occupiedBeds: t.occupiedBeds + (r.availableBeds != null ? Math.max(0, (r.totalBeds || 0) - r.availableBeds) : 0),
        }),
        { totalRooms: 0, vacantRooms: 0, occupiedRooms: 0, totalBeds: 0, vacantBeds: 0, occupiedBeds: 0 }
      )
    : null;
  const earn = can(staff.role, "earnings:view")
    ? bookingRows.reduce(
        (t, b) => {
          const got = b.payments.reduce((n, p) => n + p.amount, 0);
          return { booked: t.booked + b.amount, received: t.received + got, due: t.due + Math.max(0, b.amount - got) };
        },
        { booked: 0, received: 0, due: 0 }
      )
    : null;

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
      pendingApprovals,
      inventory: inv,
      ownerEarnings: earn,
      revenue: showMoney
        ? { total: sum(revenueAll), thisMonth: sum(revenueMonth), commission: sum(commissionAll) }
        : null,
    },
  });
}
