import { SignJWT, jwtVerify } from "jose";

// Short-lived proof that an email address passed OTP verification; exchanged for a password.
const TTL = "15m";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new Error("JWT_SECRET is missing or too short");
  return new TextEncoder().encode(s);
}

export function createSignupToken({ email, purpose, name, mobile }) {
  return new SignJWT({ email, purpose, name: name || "", mobile: mobile || "", kind: "owner-signup" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(secret());
}

export async function readSignupToken(token) {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.kind === "owner-signup" ? payload : null;
  } catch {
    return null;
  }
}
