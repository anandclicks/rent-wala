import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { activatePlan, expireLapsedPlans } from "@/lib/plans";
import { getSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { notifyOwner } from "@/lib/brevo";

/** Paid-plan subscriptions with their payments, newest first. */
export async function GET() {
  const staff = await requireStaff("owners:view");
  if (!staff) return jsonError("Unauthorized", 401);

  await expireLapsedPlans();
  const subscriptions = await prisma.subscription.findMany({
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      property: { select: { id: true, title: true, locality: true, city: true, ownerName: true, ownerMobile: true } },
      payments: true,
    },
  });
  return jsonOk({ subscriptions });
}

const schema = z.object({
  propertyId: z.string().min(1),
  months: z.coerce.number().int().min(1).max(12).default(1),
  amount: z.coerce.number().int().min(0).optional(),
  method: z.enum(["CASH", "UPI", "BANK", "CHEQUE", "ONLINE"]).default("UPI"),
  reference: z.string().max(120).optional(),
});

/**
 * Activate (or extend) the paid plan after the owner has paid (recorded manually; online payment
 * is phase 2). Amount defaults to the Settings monthly price × months.
 */
export async function POST(request) {
  const staff = await requireStaff("subscriptions:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid details");
  const f = parsed.data;

  const property = await prisma.property.findUnique({ where: { id: f.propertyId } });
  if (!property) return jsonError("Listing not found", 404);

  const settings = await getSettings();
  const amount = f.amount ?? settings.premiumMonthlyPrice * f.months;
  const subscription = await activatePlan({
    property,
    months: f.months,
    amount,
    method: f.method,
    reference: f.reference,
    actor: staff,
  });

  await logActivity(staff, "plan.activated", "Property", property.id, {
    title: property.title,
    months: f.months,
    amount,
    until: subscription.endsAt.toISOString().slice(0, 10),
  });
  await notifyOwner(
    property.ownerEmail,
    `Paid plan active: ${property.title}`,
    "Thank you! Your paid plan is active. Our sales team will now find tenants and handle visits for you.",
    [
      ["Property", property.title],
      ["Valid till", subscription.endsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })],
      ["Amount", `₹${amount.toLocaleString("en-IN")}`],
    ]
  );
  return jsonOk({ subscription }, 201);
}
