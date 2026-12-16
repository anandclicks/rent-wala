import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { can, isStaff } from "@/lib/roles";
import { isMainAdminEmail } from "@/lib/main-admin";

const COOKIE_NAME = "prw_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SECRET is missing or too short");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user) {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    mobile: user.mobile || "",
    role: user.role,
    name: user.name || "",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(getSecret());
}

export async function verifySessionToken(token) {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(token) {
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function getSessionUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload?.sub) return null;
  return {
    id: payload.sub,
    email: payload.email,
    mobile: payload.mobile,
    role: payload.role,
    name: payload.name,
  };
}

const USER_FIELDS = { id: true, name: true, email: true, mobile: true, role: true, blocked: true };

/**
 * The signed-in user as stored now (role changes and blocks apply at once, unlike the cookie).
 * Null when signed out or blocked.
 */
export async function getCurrentUser() {
  const session = await getSessionUser();
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.id }, select: USER_FIELDS });
  if (!user || user.blocked) return null;
  return { ...user, isMainAdmin: user.role === "ADMIN" && isMainAdminEmail(user.email) };
}

/** A staff user (admin, sales, support) with this permission, else null. */
export async function requireStaff(permission = "dashboard") {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role) || !can(user.role, permission)) return null;
  return user;
}

/** A user with one of these roles, else null. */
export async function requireRole(...roles) {
  const user = await getCurrentUser();
  if (!user || !roles.includes(user.role)) return null;
  return user;
}

export async function requireAdmin() {
  return requireRole("ADMIN");
}

/** The Main Admin (above the Super Admin), else null. */
export async function requireMainAdmin() {
  const user = await requireRole("ADMIN");
  return user?.isMainAdmin ? user : null;
}

/** A signed-in property owner (or admin), else null. */
export async function requireOwner() {
  return requireRole("OWNER", "ADMIN");
}

export { COOKIE_NAME };
