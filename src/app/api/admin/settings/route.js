import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { logActivity } from "@/lib/activity";

const phone = z.string().trim().regex(/^\+?\d{10,13}$/, "Enter a valid phone number");

const schema = z.object({
  callNumber: phone.optional(),
  whatsappNumber: phone.optional(),
  premiumMonthlyPrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  commissionPercent: z.coerce.number().min(0).max(100).optional(),
  commissionOnPaidPlan: z.boolean().optional(),
  callConnectFee: z.coerce.number().int().min(0).max(10_000).optional(),
  callConnectEnabled: z.boolean().optional(),
  reApprovalOnEdit: z.boolean().optional(),
  freeOwnerLeadDetails: z.boolean().optional(),
  ownerCanUpdateOccupancy: z.boolean().optional(),
});

export async function PATCH(request) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid settings");

  const settings = await prisma.siteSetting.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });
  await logActivity(admin, "settings.updated", "SiteSetting", "default", parsed.data);

  return jsonOk({ settings });
}
