import { prisma } from "@/lib/db";

/** The caller's IP from the proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return (forwarded?.split(",")[0] || request.headers.get("x-real-ip") || "unknown").trim();
}

/**
 * Allow at most `limit` hits per `windowMs` for this key. Stored in the database so it works
 * across serverless instances. Returns true when the request may go ahead.
 */
export async function rateLimit(key, limit, windowMs) {
  try {
    const since = new Date(Date.now() - windowMs);
    const hits = await prisma.rateLimitHit.count({ where: { key, createdAt: { gte: since } } });
    if (hits >= limit) return false;
    await prisma.rateLimitHit.create({ data: { key } });
    if (Math.random() < 0.02) {
      await prisma.rateLimitHit.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
    }
  } catch (err) {
    // Never lock everyone out because the limiter itself failed.
    console.error("Rate limit check failed", err.message);
  }
  return true;
}
