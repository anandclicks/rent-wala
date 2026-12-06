import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { createAndSendOtp, normalizeEmail } from "@/lib/otp";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email(),
  purpose: z.enum(["owner-signup", "owner-reset"]),
  name: z.string().trim().min(2).max(80).optional(),
  mobile: z.string().regex(/^[6-9]\d{9}$/).optional(),
});

const SENT = { message: "If this email can be used, an OTP has been sent." };

export async function POST(request) {
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Enter a valid email address");
  if (!(await rateLimit(`send-otp:${clientIp(request)}`, 10, 15 * 60 * 1000))) {
    return jsonError("Too many OTP requests from this network. Please try again in 15 minutes.", 429);
  }
  const { purpose, name, mobile } = parsed.data;
  const email = normalizeEmail(parsed.data.email);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (purpose === "owner-signup") {
    if (!name) return jsonError("Enter your name");
    if (!mobile) return jsonError("Enter a valid 10-digit mobile number");
    if (existing?.passwordHash) return jsonError("This email is already registered. Please log in.", 409);
    if (existing && !["USER", "OWNER"].includes(existing.role)) {
      return jsonError("This email belongs to a team account. Use a different email.", 409);
    }
    const mobileOwner = await prisma.user.findUnique({
      where: { mobile },
      select: { email: true, source: true, passwordHash: true },
    });
    // A bulk-imported owner (no email of their own yet) claims the account by signing up.
    const claimable = mobileOwner?.source === "import" && !mobileOwner.passwordHash && !existing;
    if (mobileOwner && mobileOwner.email !== email && !claimable) {
      return jsonError("This mobile number is already registered with another email.", 409);
    }
  } else if (!existing || existing.role !== "OWNER" || existing.blocked) {
    // Owners who signed up with an OTP only (no password yet) can set one here too.
    // Don't reveal whether the email exists.
    return jsonOk(SENT);
  }

  try {
    const result = await createAndSendOtp({ email, name: name || existing?.name, purpose });
    return jsonOk({ ...SENT, expiresAt: result.expiresAt, ...(result.devOtp ? { devOtp: result.devOtp } : {}) });
  } catch (err) {
    return jsonError(err.message || "Failed to send OTP", err.message?.startsWith("Please wait") ? 429 : 500);
  }
}
