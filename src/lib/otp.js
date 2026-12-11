import crypto from "crypto";
import { prisma } from "@/lib/db";
import { sendOtpEmail } from "@/lib/brevo";

const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
export const MAX_OTP_ATTEMPTS = 5;

export function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code) {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export async function createAndSendOtp({ email, name, purpose }) {
  const normalizedEmail = normalizeEmail(email);
  const last = await prisma.otpCode.findFirst({
    where: { email: normalizedEmail, purpose },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    const wait = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime())) / 1000);
    throw new Error(`Please wait ${wait} seconds before asking for another OTP.`);
  }
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await prisma.otpCode.deleteMany({ where: { email: normalizedEmail, purpose } });
  await prisma.otpCode.create({
    data: {
      email: normalizedEmail,
      codeHash: hashOtp(code),
      purpose,
      expiresAt,
    },
  });

  const isDev = process.env.NODE_ENV === "development";
  try {
    await sendOtpEmail(normalizedEmail, name, code, OTP_TTL_MS / 60000);
  } catch (err) {
    console.error("OTP email failed:", err.message);
    if (!isDev) {
      await prisma.otpCode.deleteMany({ where: { email: normalizedEmail, purpose } });
      throw new Error("We couldn't send the OTP email right now. Please try again in a few minutes.");
    }
  }

  // In production the code reaches the user only by email. On a local dev server it is also
  // returned so sign-in can be tested without a working mailbox.
  return { expiresAt, devOtp: isDev ? code : undefined };
}

export async function verifyOtp({ email, code, purpose }) {
  const normalizedEmail = normalizeEmail(email);
  const record = await prisma.otpCode.findFirst({
    where: { email: normalizedEmail, purpose },
    orderBy: { createdAt: "desc" },
  });

  if (!record) return { ok: false, error: "OTP expired or not found" };
  if (record.expiresAt < new Date()) {
    await prisma.otpCode.delete({ where: { id: record.id } });
    return { ok: false, error: "OTP expired" };
  }
  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.otpCode.delete({ where: { id: record.id } });
    return { ok: false, error: "Too many wrong attempts. Please request a new OTP." };
  }
  if (record.codeHash !== hashOtp(code)) {
    await prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, error: "Invalid OTP" };
  }

  await prisma.otpCode.delete({ where: { id: record.id } });
  return { ok: true };
}
