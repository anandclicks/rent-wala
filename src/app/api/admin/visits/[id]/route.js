import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { can } from "@/lib/roles";
import { logActivity } from "@/lib/activity";

const schema = z
  .object({
    status: z.enum(["SCHEDULED", "DONE", "CANCELLED", "NO_SHOW"]).optional(),
    notes: z.string().max(2000).optional(),
    scheduledAt: z.coerce.date().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Nothing to change");

/** Update a visit. Marking it done moves the lead to VISITED (if it was not further along). */
export async function PATCH(request, { params }) {
  const staff = await requireStaff("visits:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");

  const visit = await prisma.visit.findUnique({ where: { id }, include: { inquiry: true, property: { select: { title: true } } } });
  if (!visit) return jsonError("Visit not found", 404);
  const mine = visit.assignedToId === staff.id || visit.inquiry?.assignedToId === staff.id;
  if (!can(staff.role, "leads:all") && !mine) return jsonError("Visit not found", 404);

  const updated = await prisma.visit.update({ where: { id }, data: parsed.data });
  if (parsed.data.status === "DONE" && visit.inquiry && ["NEW", "CALLED"].includes(visit.inquiry.status)) {
    await prisma.inquiry.update({ where: { id: visit.inquiry.id }, data: { status: "VISITED" } });
  }
  await logActivity(staff, "visit.updated", "Visit", id, {
    property: visit.property.title,
    ...(parsed.data.status ? { status: `${visit.status} → ${parsed.data.status}` } : {}),
  });
  return jsonOk({ visit: updated });
}
