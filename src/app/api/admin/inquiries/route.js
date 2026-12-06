import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { can } from "@/lib/roles";

const STATUSES = ["NEW", "CALLED", "VISITED", "BOOKED", "CLOSED", "LOST"];

/**
 * Customer leads (enquiries). Sales executives only see leads assigned to them.
 * Filters: ?status=NEW, ?assigned=me|none|<userId>, ?q= (name, mobile, property).
 */
export async function GET(request) {
  const staff = await requireStaff("leads:view");
  if (!staff) return jsonError("Unauthorized", 401);

  const params = new URL(request.url).searchParams;
  const status = params.get("status");
  const assigned = params.get("assigned");
  const q = params.get("q")?.trim();

  const where = { AND: [] };
  if (!can(staff.role, "leads:all")) where.AND.push({ assignedToId: staff.id });
  if (STATUSES.includes(status)) where.AND.push({ status });
  if (assigned === "me") where.AND.push({ assignedToId: staff.id });
  else if (assigned === "none") where.AND.push({ assignedToId: null });
  else if (assigned) where.AND.push({ assignedToId: assigned });
  if (q) {
    where.AND.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { mobile: { contains: q } },
        { property: { title: { contains: q, mode: "insensitive" } } },
        { property: { locality: { contains: q, mode: "insensitive" } } },
      ],
    });
  }

  const [inquiries, counts] = await Promise.all([
    prisma.inquiry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
      include: {
        property: {
          select: { id: true, title: true, city: true, locality: true, slug: true, ownerName: true, ownerMobile: true, plan: true },
        },
        assignedTo: { select: { id: true, name: true } },
        visits: { orderBy: { scheduledAt: "desc" }, include: { assignedTo: { select: { id: true, name: true } } } },
        bookings: { orderBy: { createdAt: "desc" } },
      },
    }),
    prisma.inquiry.groupBy({
      by: ["status"],
      where: can(staff.role, "leads:all") ? {} : { assignedToId: staff.id },
      _count: true,
    }),
  ]);

  return jsonOk({
    inquiries,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
  });
}
