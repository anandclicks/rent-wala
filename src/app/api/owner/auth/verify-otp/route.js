import { z } from "zod";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { normalizeEmail, verifyOtp } from "@/lib/otp";
import { createSignupToken } from "@/lib/signup-token";

const schema = z.object({
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/),
  purpose: z.enum(["owner-signup", "owner-reset"]),
  name: z.string().trim().min(2).max(80).optional(),
  mobile: z.string().regex(/^[6-9]\d{9}$/).optional(),
});

export async function POST(request) {
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Enter the 6-digit OTP");
  const { otp, purpose, name, mobile } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  const verified = await verifyOtp({ email, code: otp, purpose });
  if (!verified.ok) return jsonError(verified.error, 401);

  const signupToken = await createSignupToken({ email, purpose, name, mobile });
  return jsonOk({ signupToken });
}
