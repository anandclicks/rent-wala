import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

/**
 * What each owner has earned and what customers still owe them, from bookings:
 * booked = sum of booking amounts, received = rent payments recorded on them, due = the rest.
 */
export async function GET() {
  const staff = await requireStaff("earnings:view");
  if (!staff) return jsonError("Unauthorized", 401);

  const bookings = await prisma.booking.findMany({
    where: { status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: {
      property: { select: { id: true, title: true, locality: true, city: true, ownerId: true, ownerName: true, ownerMobile: true } },
      payments: { where: { kind: "RENT" }, orderBy: { receivedAt: "desc" } },
    },
  });

  const owners = new Map();
  for (const b of bookings) {
    const p = b.property;
    const key = p.ownerId || `name:${p.ownerName || "unknown"}`;
    if (!owners.has(key)) {
      owners.set(key, { key, ownerName: p.ownerName || "Unknown owner", ownerMobile: p.ownerMobile || "", booked: 0, received: 0, due: 0, bookings: [] });
    }
    const o = owners.get(key);
    const received = b.payments.reduce((n, x) => n + x.amount, 0);
    const due = Math.max(0, b.amount - received);
    o.booked += b.amount;
    o.received += received;
    o.due += due;
    o.bookings.push({
      id: b.id,
      property: `${p.title}, ${p.locality}`,
      customerName: b.customerName,
      customerMobile: b.customerMobile,
      amount: b.amount,
      received,
      due,
      createdAt: b.createdAt,
      payments: b.payments.map((x) => ({ id: x.id, amount: x.amount, method: x.method, receivedAt: x.receivedAt })),
    });
  }

  const list = [...owners.values()].sort((a, b) => b.due - a.due);
  const totals = list.reduce((t, o) => ({ booked: t.booked + o.booked, received: t.received + o.received, due: t.due + o.due }), { booked: 0, received: 0, due: 0 });
  return jsonOk({ owners: list, totals });
}
