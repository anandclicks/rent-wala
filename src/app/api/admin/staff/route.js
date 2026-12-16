import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser, requireAdmin, requireStaff } from "@/lib/auth";
import { isMainAdminEmail } from "@/lib/main-admin";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { normalizeEmail } from "@/lib/otp";
import { assignableRoles, STAFF_ROLES } from "@/lib/roles";
import { logActivity } from "@/lib/activity";

/** Team accounts. Admins see everything; managers get the list for assigning leads and visits. */
export async function GET() {
  const user = await requireStaff("dashboard");
  if (!user) return jsonError("Unauthorized", 401);
  const isAdmin = user.role === "ADMIN";
  const me = await getCurrentUser();
  const assignable = assignableRoles(user.role, me?.isMainAdmin);

  const staff = await prisma.user.findMany({
    where: { role: { in: STAFF_ROLES }, ...(isAdmin ? {} : { blocked: false }) },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      role: true,
      ...(isAdmin ? { email: true, mobile: true, blocked: true, createdAt: true } : {}),
      _count: { select: { assignedLeads: true } },
    },
  });

  // The Main Admin also sees the latest access changes.
  const recent = me?.isMainAdmin
    ? await prisma.activityLog.findMany({
        where: { action: { startsWith: "staff." } },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: { id: true, actorName: true, action: true, details: true, createdAt: true },
      })
    : [];
  return jsonOk({
    staff: staff.map((s) => ({ ...s, locked: isAdmin ? isMainAdminEmail(s.email) : false })),
    assignable,
    isMainAdmin: !!me?.isMainAdmin,
    recent,
  });
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter the name").max(80),
  email: z.string().trim().email("Enter a valid email"),
  mobile: z.union([z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"), z.literal("")]).optional(),
  role: z.enum(STAFF_ROLES),
});

/**
 * Add a team member. They sign in on the site with their email and an OTP (Sign In button),
 * then open /admin. An existing customer account with that email is turned into a team account.
 */
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const parsed = createSchema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid details");
  const { name, role } = parsed.data;
  const email = normalizeEmail(parsed.data.email);
  if (!assignableRoles(admin.role, admin.isMainAdmin).includes(role)) {
    return jsonError("Only the Main Admin can add a Super Admin or Secondary Admin.", 403);
  }
  if (isMainAdminEmail(email)) return jsonError("This is the Main Admin account.", 409);
  const mobile = parsed.data.mobile || null;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role === "OWNER") {
    return jsonError("This email is an owner account. Use a different email for the team account.", 409);
  }
  if (existing && STAFF_ROLES.includes(existing.role)) return jsonError("This email is already on the team.", 409);

  try {
    const user = existing
      ? await prisma.user.update({ where: { id: existing.id }, data: { role, name, ...(mobile ? { mobile } : {}) } })
      : await prisma.user.create({ data: { email, name, mobile, role } });
    await logActivity(admin, "staff.created", "User", user.id, { name, email, role });
    return jsonOk({ user: { id: user.id, name: user.name, email: user.email, role: user.role } }, 201);
  } catch {
    return jsonError("This mobile number is already used by another account.", 409);
  }
}
