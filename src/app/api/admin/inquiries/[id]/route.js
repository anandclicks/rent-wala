import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { can, STAFF_ROLES } from "@/lib/roles";
import { logActivity } from "@/lib/activity";
import { appUrl, sendNotification } from "@/lib/brevo";

const schema = z
  .object({
    status: z.enum(["NEW", "CALLED", "VISITED", "BOOKED", "CLOSED", "LOST"]).optional(),
    notes: z.string().max(5000).optional(),
    assignedToId: z.string().min(1).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, "Nothing to change");

/** Update a lead's status / notes, or assign it to a team member. */
export async function PATCH(request, { params }) {
  const staff = await requireStaff("leads:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");
  const data = parsed.data;

  const lead = await prisma.inquiry.findUnique({ where: { id }, include: { property: { select: { title: true } } } });
  if (!lead) return jsonError("Lead not found", 404);
  if (!can(staff.role, "leads:all") && lead.assignedToId !== staff.id) return jsonError("Lead not found", 404);

  let assignee = null;
  if ("assignedToId" in data) {
    if (!can(staff.role, "leads:assign")) return jsonError("Only a manager can assign leads", 403);
    if (data.assignedToId) {
      assignee = await prisma.user.findUnique({ where: { id: data.assignedToId }, select: { id: true, name: true, email: true, role: true, blocked: true } });
      if (!assignee || !STAFF_ROLES.includes(assignee.role) || assignee.blocked) return jsonError("Choose an active team member");
    }
  }

  const updated = await prisma.inquiry.update({
    where: { id },
    data,
    include: { assignedTo: { select: { id: true, name: true } } },
  });

  const changes = {};
  if (data.status && data.status !== lead.status) changes.status = `${lead.status} → ${data.status}`;
  if ("assignedToId" in data && data.assignedToId !== lead.assignedToId) changes.assignedTo = assignee?.name || "nobody";
  if ("notes" in data && data.notes !== (lead.notes || "")) changes.notes = "updated";
  if (Object.keys(changes).length) {
    await logActivity(staff, "lead.updated", "Inquiry", id, { customer: lead.name, property: lead.property.title, ...changes });
  }

  if (assignee && assignee.id !== staff.id && data.assignedToId !== lead.assignedToId) {
    await sendNotification({
      to: assignee.email,
      subject: `New lead assigned to you: ${lead.name}`,
      intro: `${staff.name || "Your manager"} assigned you a lead.`,
      rows: [
        ["Customer", lead.name],
        ["Mobile", lead.mobile],
        ["Property", lead.property.title],
      ],
      link: appUrl("/admin/inquiries?assigned=me"),
      linkLabel: "Open my leads",
    });
  }

  return jsonOk({ inquiry: updated });
}
