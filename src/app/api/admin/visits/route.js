import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { can, STAFF_ROLES } from "@/lib/roles";
import { logActivity } from "@/lib/activity";

const VISIT_INCLUDE = {
  property: { select: { id: true, title: true, locality: true, city: true, address: true, slug: true, ownerName: true, ownerMobile: true } },
  inquiry: { select: { id: true, name: true, mobile: true, status: true } },
  assignedTo: { select: { id: true, name: true } },
};

/** Property visits. ?scope=upcoming (default) | past | all. Executives see only their own. */
export async function GET(request) {
  const staff = await requireStaff("leads:view");
  if (!staff) return jsonError("Unauthorized", 401);

  const scope = new URL(request.url).searchParams.get("scope") || "upcoming";
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const where = { AND: [] };
  if (!can(staff.role, "leads:all")) {
    where.AND.push({ OR: [{ assignedToId: staff.id }, { inquiry: { assignedToId: staff.id } }] });
  }
  if (scope === "upcoming") where.AND.push({ scheduledAt: { gte: startOfToday } });
  if (scope === "past") where.AND.push({ scheduledAt: { lt: startOfToday } });

  const visits = await prisma.visit.findMany({
    where,
    orderBy: { scheduledAt: scope === "upcoming" ? "asc" : "desc" },
    take: 500,
    include: VISIT_INCLUDE,
  });
  return jsonOk({ visits });
}

const schema = z
  .object({
    inquiryId: z.string().min(1).optional(),
    propertyId: z.string().min(1).optional(),
    scheduledAt: z.coerce.date(),
    assignedToId: z.string().min(1).nullable().optional(),
    notes: z.string().max(2000).optional(),
  })
  .refine((d) => d.inquiryId || d.propertyId, "Choose the lead or property");

/** Schedule a visit for a lead (or directly for a property). */
export async function POST(request) {
  const staff = await requireStaff("visits:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid visit details");
  const f = parsed.data;

  let propertyId = f.propertyId;
  let lead = null;
  if (f.inquiryId) {
    lead = await prisma.inquiry.findUnique({ where: { id: f.inquiryId } });
    if (!lead) return jsonError("Lead not found", 404);
    if (!can(staff.role, "leads:all") && lead.assignedToId !== staff.id) return jsonError("Lead not found", 404);
    propertyId = lead.propertyId;
  } else if (!can(staff.role, "leads:all")) {
    return jsonError("Schedule visits from one of your leads", 403);
  }

  // Executives can only schedule visits for themselves.
  let assignedToId = can(staff.role, "leads:assign") ? (f.assignedToId ?? lead?.assignedToId ?? staff.id) : staff.id;
  if (assignedToId) {
    const assignee = await prisma.user.findUnique({ where: { id: assignedToId }, select: { role: true, blocked: true } });
    if (!assignee || !STAFF_ROLES.includes(assignee.role) || assignee.blocked) assignedToId = staff.id;
  }

  const visit = await prisma.visit.create({
    data: { propertyId, inquiryId: lead?.id, scheduledAt: f.scheduledAt, assignedToId, notes: f.notes || null, createdById: staff.id },
    include: VISIT_INCLUDE,
  });
  await logActivity(staff, "visit.scheduled", "Visit", visit.id, {
    property: visit.property.title,
    customer: lead?.name,
    at: f.scheduledAt.toISOString(),
  });
  return jsonOk({ visit }, 201);
}
