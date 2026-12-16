import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createAndSendOtp, normalizeEmail } from "@/lib/otp";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isMainAdminEmail } from "@/lib/main-admin";

const schema = z.object({
  email: z.string().email(),
  purpose: z.enum(["login", "register"]),
  name: z.string().min(2).optional(),
  mobile: z.string().regex(/^\d{10}$/).optional(),
});

export async function POST(request) {
  const body = await parseBody(request);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid email or purpose");

  if (!(await rateLimit(`send-otp:${clientIp(request)}`, 10, 15 * 60 * 1000))) {
    return jsonError("Too many OTP requests from this network. Please try again in 15 minutes.", 429);
  }
  const { email, purpose, name, mobile } = parsed.data;
  const normalizedEmail = normalizeEmail(email);
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  const isMain = isMainAdminEmail(normalizedEmail);
  // The Main Admin account is created automatically on first sign-in.
  if (purpose === "login" && !existing && !isMain) {
    return jsonError("No account found. Please sign up first.", 404);
  }
  if (existing?.blocked && !isMain) return jsonError("This account is blocked. Please contact us.", 403);
  if (purpose === "register") {
    if (existing) return jsonError("Account already exists. Please sign in.", 409);
    if (!name) return jsonError("Name is required for sign up");
    if (!mobile) return jsonError("Enter a valid 10-digit mobile number");
    if (!/^[6-9]/.test(mobile) && normalizedEmail !== normalizeEmail(process.env.ADMIN_EMAIL || "") && !isMain) {
      return jsonError("Enter a valid 10-digit mobile number");
    }
    const mobileTaken = await prisma.user.findUnique({ where: { mobile }, select: { id: true } });
    if (mobileTaken) return jsonError("This mobile number is already registered. Please sign in.", 409);
  }

  try {
    const result = await createAndSendOtp({
      email: normalizedEmail,
      name: name || existing?.name,
      purpose,
    });
    return jsonOk({ message: "OTP sent to your email", expiresAt: result.expiresAt, devOtp: result.devOtp });
  } catch (err) {
    return jsonError(err.message || "Failed to send OTP", err.message?.startsWith("Please wait") ? 429 : 500);
  }
}
