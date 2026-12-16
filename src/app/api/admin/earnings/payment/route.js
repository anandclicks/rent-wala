import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  bookingId: z.string().min(1),
  amount: z.coerce.number().int().positive("Enter the amount received"),
  method: z.enum(["CASH", "UPI", "BANK", "CHEQUE", "ONLINE"]).default("CASH"),
  reference: z.string().max(120).optional(),
});

/** Record rent a customer paid to the owner against a booking (reduces the due amount). */
export async function POST(request) {
  const staff = await requireStaff("payments:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid payment");
  const f = parsed.data;

  const booking = await prisma.booking.findUnique({
    where: { id: f.bookingId },
    include: { property: { select: { title: true } }, payments: { where: { kind: "RENT" }, select: { amount: true } } },
  });
  if (!booking) return jsonError("Booking not found", 404);
  const received = booking.payments.reduce((n, p) => n + p.amount, 0);
  if (received + f.amount > booking.amount) {
    return jsonError(`Only ₹${(booking.amount - received).toLocaleString("en-IN")} is due on this booking.`);
  }

  const payment = await prisma.payment.create({
    data: {
      kind: "RENT",
      amount: f.amount,
      method: f.method,
      reference: f.reference || null,
      bookingId: booking.id,
      propertyId: booking.propertyId,
      recordedById: staff.id,
    },
  });
  await logActivity(staff, "rent.payment", "Booking", booking.id, {
    property: booking.property.title,
    customer: booking.customerName,
    received: f.amount,
  });
  return jsonOk({ payment }, 201);
}
