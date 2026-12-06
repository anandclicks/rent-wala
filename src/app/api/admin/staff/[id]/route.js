import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { STAFF_ROLES } from "@/lib/roles";
import { logActivity } from "@/lib/activity";

const schema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    role: z.enum(STAFF_ROLES).optional(),
    blocked: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Nothing to change");

/** Change a team member's role or name, or deactivate them (blocked). */
export async function PATCH(request, { params }) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");
  if (id === admin.id && (parsed.data.blocked || (parsed.data.role && parsed.data.role !== "ADMIN"))) {
    return jsonError("You cannot remove your own admin access.");
  }

  const target = await prisma.user.findUnique({ where: { id }, select: { role: true, name: true } });
  if (!target || !STAFF_ROLES.includes(target.role)) return jsonError("Team member not found", 404);

  const user = await prisma.user.update({
    where: { id },
    data: parsed.data,
    select: { id: true, name: true, role: true, blocked: true },
  });
  await logActivity(admin, "staff.updated", "User", id, { name: user.name, ...parsed.data, previousRole: target.role });
  // Leads of a deactivated executive go back to the unassigned pool.
  if (parsed.data.blocked) await prisma.inquiry.updateMany({ where: { assignedToId: id }, data: { assignedToId: null } });
  return jsonOk({ user });
}
