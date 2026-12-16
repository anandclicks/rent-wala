import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

/**
 * Bookings and money for the signed-in owner's own properties only: how many bookings, how many
 * are still pending, the rent booked, what has been received and what is still due from customers.
 * Customer mobile numbers are not included.
 */
export async function GET() {
  const owner = await requireOwner();
  if (!owner) return jsonError("Please sign in as an owner", 401);

  const bookings = await prisma.booking.findMany({
    where: { property: { ownerId: owner.id }, status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: {
      id: true,
      propertyId: true,
      customerName: true,
      amount: true,
      status: true,
      createdAt: true,
      payments: { where: { kind: "RENT" }, orderBy: { receivedAt: "desc" }, select: { id: true, amount: true, method: true, receivedAt: true } },
    },
  });

  const byProperty = {};
  const totals = { bookings: 0, pendingBookings: 0, booked: 0, received: 0, due: 0 };
  for (const b of bookings) {
    const received = b.payments.reduce((n, p) => n + p.amount, 0);
    const due = Math.max(0, b.amount - received);
    const row = (byProperty[b.propertyId] ||= { bookings: 0, pendingBookings: 0, booked: 0, received: 0, due: 0, list: [] });
    for (const t of [row, totals]) {
      t.bookings += 1;
      if (b.status === "PENDING") t.pendingBookings += 1;
      t.booked += b.amount;
      t.received += received;
      t.due += due;
    }
    row.list.push({ id: b.id, customerName: b.customerName, amount: b.amount, received, due, status: b.status, createdAt: b.createdAt, payments: b.payments });
  }
  return jsonOk({ totals, byProperty });
}
