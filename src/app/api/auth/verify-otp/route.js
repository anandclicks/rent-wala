import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { normalizeEmail, verifyOtp } from "@/lib/otp";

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
        name,
        mobile,
        // The configured admin email becomes the admin when it signs up.
        role: normalizedEmail === normalizeEmail(process.env.ADMIN_EMAIL || "") ? "ADMIN" : "USER",
      },
    });
  }

  if (!user) return jsonError("User not found", 404);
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
    },
  });
}
