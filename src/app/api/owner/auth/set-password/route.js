import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { PASSWORD_RULE, hashPassword, isStrongPassword } from "@/lib/password";
import { readSignupToken } from "@/lib/signup-token";

const schema = z.object({ signupToken: z.string().min(20), password: z.string().max(100) });

export async function POST(request) {
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Invalid request");
  if (!isStrongPassword(parsed.data.password)) return jsonError(PASSWORD_RULE);

  const claims = await readSignupToken(parsed.data.signupToken);
  if (!claims) return jsonError("Your verification expired. Please start again.", 401);

  const email = claims.email;
  const passwordHash = await hashPassword(parsed.data.password);
  let user = await prisma.user.findUnique({ where: { email } });

  if (claims.purpose === "owner-signup") {
    if (user?.passwordHash) return jsonError("This email is already registered. Please log in.", 409);
    if (user && !["USER", "OWNER"].includes(user.role)) return jsonError("Use a different email.", 409);
    const data = {
      passwordHash,
      emailVerifiedAt: new Date(),
      failedLogins: 0,
      lockedUntil: null,
      role: "OWNER",
    };
    // A bulk-imported owner with this mobile number takes over that account (and its listings).
    const imported =
      !user && claims.mobile
        ? await prisma.user.findFirst({ where: { mobile: claims.mobile, source: "import", passwordHash: null } })
        : null;
    try {
      if (imported) {
        user = await prisma.user.update({
          where: { id: imported.id },
          data: { ...data, email, name: claims.name || imported.name, source: null },
        });
        await prisma.property.updateMany({ where: { ownerId: imported.id }, data: { ownerEmail: email, ownerName: user.name } });
      } else {
        user = user
          ? await prisma.user.update({ where: { id: user.id }, data: { ...data, name: user.name || claims.name, mobile: user.mobile || claims.mobile || null } })
          : await prisma.user.create({ data: { ...data, email, name: claims.name, mobile: claims.mobile || null } });
      }
    } catch {
      return jsonError("This mobile number is already registered with another email.", 409);
    }
  } else {
    if (!user || user.role !== "OWNER" || user.blocked) return jsonError("Account not found", 404);
    user = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, failedLogins: 0, lockedUntil: null },
    });
  }

  await setSessionCookie(await createSessionToken(user));
  return jsonOk({ user: { id: user.id, name: user.name, email: user.email, mobile: user.mobile, role: user.role } });
}
