import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { getSettings } from "@/lib/settings";
import { isPlanActive } from "@/lib/plans";
import { logActivity } from "@/lib/activity";

/** Bookings with their commission and payments, newest first. */
export async function GET() {
  const staff = await requireStaff("leads:all");
  if (!staff) return jsonError("Unauthorized", 401);

  const bookings = await prisma.booking.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      property: { select: { id: true, title: true, locality: true, city: true, ownerName: true, ownerMobile: true, plan: true } },
      inquiry: { select: { id: true, name: true } },
      payments: { orderBy: { receivedAt: "desc" } },
    },
  });
  return jsonOk({
    bookings: bookings.map((b) => ({
      ...b,
      commissionReceived: b.payments.filter((p) => p.kind !== "RENT").reduce((n, p) => n + p.amount, 0),
    })),
  });
}

const schema = z
  .object({
    inquiryId: z.string().min(1).optional(),
    propertyId: z.string().min(1).optional(),
    customerName: z.string().trim().min(2).max(80).optional(),
    customerMobile: z.union([z.string().regex(/^[6-9]\d{9}$/), z.literal("")]).optional(),
    amount: z.coerce.number().int().positive("Enter the booking amount"),
    commissionPercent: z.coerce.number().min(0).max(100).optional(),
    status: z.enum(["PENDING", "CONFIRMED", "CANCELLED"]).optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine((d) => d.inquiryId || d.propertyId, "Choose the lead or property");

/**
 * Record a booking. Commission defaults to the Settings %; when the property is on an active
 * paid plan and "commission on paid plan" is off, it defaults to 0%. A booking moves the lead to BOOKED.
 */
export async function POST(request) {
  const staff = await requireStaff("bookings:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid booking details");
  const f = parsed.data;

  const lead = f.inquiryId ? await prisma.inquiry.findUnique({ where: { id: f.inquiryId } }) : null;
  if (f.inquiryId && !lead) return jsonError("Lead not found", 404);
  const property = await prisma.property.findUnique({ where: { id: lead?.propertyId || f.propertyId } });
  if (!property) return jsonError("Property not found", 404);

  const customerName = f.customerName || lead?.name;
  if (!customerName) return jsonError("Enter the customer's name");

  const settings = await getSettings();
  const defaultPercent = isPlanActive(property) && !settings.commissionOnPaidPlan ? 0 : settings.commissionPercent;
  const commissionPercent = f.commissionPercent ?? defaultPercent;

  const booking = await prisma.booking.create({
    data: {
      propertyId: property.id,
      inquiryId: lead?.id,
      customerName,
      customerMobile: f.customerMobile || lead?.mobile || null,
      amount: f.amount,
      commissionPercent,
      commissionAmount: Math.round((f.amount * commissionPercent) / 100),
      status: f.status || "PENDING",
      notes: f.notes || null,
      createdById: staff.id,
    },
  });
  if (lead && booking.status !== "CANCELLED" && lead.status !== "CLOSED") {
    await prisma.inquiry.update({ where: { id: lead.id }, data: { status: "BOOKED" } });
  }
  await logActivity(staff, "booking.created", "Booking", booking.id, {
    property: property.title,
    customer: customerName,
    amount: f.amount,
    commission: booking.commissionAmount,
  });
  return jsonOk({ booking }, 201);
}
