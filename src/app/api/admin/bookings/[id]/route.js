import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { logActivity } from "@/lib/activity";

const METHODS = ["CASH", "UPI", "BANK", "CHEQUE", "ONLINE"];

const schema = z
  .object({
    status: z.enum(["PENDING", "CONFIRMED", "CANCELLED"]).optional(),
    notes: z.string().max(2000).optional(),
    amount: z.coerce.number().int().positive().optional(),
    commissionPercent: z.coerce.number().min(0).max(100).optional(),
    payment: z
      .object({
        amount: z.coerce.number().int().positive("Enter the amount received"),
        method: z.enum(METHODS).default("CASH"),
        reference: z.string().max(120).optional(),
      })
      .optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Nothing to change");

/** Update a booking, or record commission received on it. Confirming closes the lead. */
export async function PATCH(request, { params }) {
  const staff = await requireStaff("bookings:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");
  const { payment, ...fields } = parsed.data;

  const booking = await prisma.booking.findUnique({ where: { id }, include: { property: { select: { title: true } } } });
  if (!booking) return jsonError("Booking not found", 404);

  const amount = fields.amount ?? booking.amount;
  const percent = fields.commissionPercent ?? booking.commissionPercent;
  const updated = await prisma.booking.update({
    where: { id },
    data: { ...fields, commissionAmount: Math.round((amount * percent) / 100) },
  });

  if (payment) {
    await prisma.payment.create({
      data: {
        kind: "COMMISSION",
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference || null,
        bookingId: id,
        propertyId: booking.propertyId,
        recordedById: staff.id,
      },
    });
  }
  if (fields.status === "CONFIRMED" && booking.inquiryId) {
    await prisma.inquiry.update({ where: { id: booking.inquiryId }, data: { status: "CLOSED" } });
  }

  await logActivity(staff, payment ? "booking.payment" : "booking.updated", "Booking", id, {
    property: booking.property.title,
    ...(fields.status ? { status: `${booking.status} → ${fields.status}` } : {}),
    ...(payment ? { received: payment.amount, method: payment.method } : {}),
  });
  return jsonOk({ booking: updated });
}
