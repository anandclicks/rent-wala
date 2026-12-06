import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { normalizeEmail } from "@/lib/otp";

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const schema = z.object({ email: z.string().email(), password: z.string().min(1).max(100) });
const BAD = "Email or password is incorrect.";

export async function POST(request) {
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Enter your email and password");
  const email = normalizeEmail(parsed.data.email);

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user?.passwordHash || user.role !== "OWNER") return jsonError(BAD, 401);
  if (user.blocked) return jsonError("This account is blocked. Please contact us.", 403);

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return jsonError(`Too many wrong attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or reset your password.`, 429);
  }

  if (!(await verifyPassword(parsed.data.password, user.passwordHash))) {
    const fails = user.failedLogins + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: fails >= MAX_FAILS
        ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
        : { failedLogins: fails },
    });
    return jsonError(BAD, 401);
  }

  if (user.failedLogins || user.lockedUntil) {
    await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
  await setSessionCookie(await createSessionToken(user));
  return jsonOk({ user: { id: user.id, name: user.name, email: user.email, mobile: user.mobile, role: user.role } });
}
