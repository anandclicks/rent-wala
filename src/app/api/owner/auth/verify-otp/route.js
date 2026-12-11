import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { normalizeEmail, verifyOtp } from "@/lib/otp";

const schema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/),
  purpose: z.enum(["owner-signup", "owner-login"]),
  name: z.string().trim().min(2).max(80).optional(),
  mobile: z.string().regex(/^[6-9]\d{9}$/).optional(),
});

/** Owner sign-up and login are both OTP-only: a verified OTP starts the session. */
export async function POST(request) {
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Enter the 6-digit OTP");
  const { otp, purpose, name, mobile } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  const verified = await verifyOtp({ email, code: otp, purpose });
  if (!verified.ok) return jsonError(verified.error, 401);

  let user = await prisma.user.findUnique({ where: { email } });

  if (purpose === "owner-signup") {
    if (user?.role === "OWNER") return jsonError("This email is already registered. Please log in.", 409);
    if (user && user.role !== "USER") return jsonError("Use a different email.", 409);
    if (!name || !mobile) return jsonError("Name and mobile number are required");
    const data = { role: "OWNER", emailVerifiedAt: new Date() };
    const imported = !user
      ? await prisma.user.findFirst({ where: { mobile, source: "import", passwordHash: null } })
      : null;
    try {
      if (imported) {
        user = await prisma.user.update({ where: { id: imported.id }, data: { ...data, email, name, source: null } });
        await prisma.property.updateMany({ where: { ownerId: imported.id }, data: { ownerEmail: email, ownerName: name } });
      } else if (user) {
        user = await prisma.user.update({ where: { id: user.id }, data: { ...data, name: user.name || name, mobile: user.mobile || mobile } });
      } else {
        user = await prisma.user.create({ data: { ...data, email, name, mobile } });
      }
    } catch {
      return jsonError("This mobile number is already registered with another email.", 409);
    }
  } else if (!user || user.role !== "OWNER") {
    return jsonError("No owner account found for this email.", 404);
  }

  if (user.blocked) return jsonError("This account is blocked. Please contact us.", 403);
  await setSessionCookie(await createSessionToken(user));
  return jsonOk({ user: { id: user.id, name: user.name, email: user.email, mobile: user.mobile, role: user.role } });
}
