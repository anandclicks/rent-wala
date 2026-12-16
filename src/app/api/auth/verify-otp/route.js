import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { normalizeEmail, verifyOtp } from "@/lib/otp";
import { isMainAdminEmail, MAIN_ADMIN_NAME } from "@/lib/main-admin";

const schema = z.object({
  email: z.string().email(),
  otp: z.string().length(6),
  purpose: z.enum(["login", "register"]),
  name: z.string().min(2).optional(),
  mobile: z.string().regex(/^\d{10}$/).optional(),
});

export async function POST(request) {
  const body = await parseBody(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid request");

  const { email, otp, purpose, name, mobile } = parsed.data;
  const normalizedEmail = normalizeEmail(email);
  const verified = await verifyOtp({ email: normalizedEmail, code: otp, purpose });
  if (!verified.ok) return jsonError(verified.error, 401);

  let user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  const isMain = isMainAdminEmail(normalizedEmail);
  // The Main Admin account is created on first sign-in (the email OTP proves it is them).
  if (isMain && !user && purpose === "login") {
    user = await prisma.user.create({ data: { email: normalizedEmail, name: MAIN_ADMIN_NAME, role: "ADMIN" } });
  }

  if (purpose === "register") {
    if (!name) return jsonError("Name is required");
    if (!mobile) return jsonError("Mobile number is required");
    if (user) return jsonError("Account already exists. Please sign in.", 409);
    if (await prisma.user.findUnique({ where: { mobile }, select: { id: true } })) {
      return jsonError("This mobile number is already registered. Please sign in.", 409);
    }
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: isMain ? MAIN_ADMIN_NAME : name,
        mobile,
        // The configured admin email becomes the admin when it signs up.
        role: isMain || normalizedEmail === normalizeEmail(process.env.ADMIN_EMAIL || "") ? "ADMIN" : "USER",
      },
    });
  }

  if (!user) return jsonError("User not found", 404);
  // The Main Admin is always an active Super Admin level account named "Main Admin".
  if (isMain && (user.role !== "ADMIN" || user.blocked || user.name !== MAIN_ADMIN_NAME)) {
    user = await prisma.user.update({ where: { id: user.id }, data: { role: "ADMIN", blocked: false, name: MAIN_ADMIN_NAME } });
  }
  if (user.blocked) return jsonError("This account is blocked. Please contact us.", 403);

  const token = await createSessionToken(user);
  await setSessionCookie(token);

  return jsonOk({
    user: {
      id: user.id,
      name: user.name,
      mobile: user.mobile,
      email: user.email,
      role: user.role,
      isMainAdmin: user.role === "ADMIN" && isMain,
    },
  });
}
