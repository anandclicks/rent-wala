import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { refreshSiteListings } from "@/lib/listed-properties";

const schema = z
  .object({ ownerVerified: z.boolean().optional(), blocked: z.boolean().optional() })
  .refine((d) => Object.keys(d).length > 0, "Nothing to change");

/** Verify or block an owner. A blocked owner cannot sign in and their listings leave the site. */
export async function PATCH(request, { params }) {
  const staff = await requireStaff("owners:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");

  const owner = await prisma.user.findUnique({ where: { id }, select: { role: true, name: true, blocked: true } });
  if (!owner || owner.role !== "OWNER") return jsonError("Owner not found", 404);

  const user = await prisma.user.update({
    where: { id },
    data: parsed.data,
    select: { id: true, ownerVerified: true, blocked: true },
  });
  if ("ownerVerified" in parsed.data) {
    await logActivity(staff, parsed.data.ownerVerified ? "owner.verified" : "owner.unverified", "User", id, { name: owner.name });
  }
  if ("blocked" in parsed.data && parsed.data.blocked !== owner.blocked) {
    await logActivity(staff, parsed.data.blocked ? "owner.blocked" : "owner.unblocked", "User", id, { name: owner.name });
    refreshSiteListings();
  }
  return jsonOk({ owner: user });
}
