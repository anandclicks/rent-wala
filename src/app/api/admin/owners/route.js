import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { expireLapsedPlans, isPlanActive } from "@/lib/plans";

/** Owner accounts with their properties (status, plan, leads), newest first. ?q= searches. */
export async function GET(request) {
  const staff = await requireStaff("owners:view");
  if (!staff) return jsonError("Unauthorized", 401);

  await expireLapsedPlans();
  const q = new URL(request.url).searchParams.get("q")?.trim();
  const owners = await prisma.user.findMany({
    where: {
      role: "OWNER",
      ...(q
        ? { OR: ["name", "email", "mobile"].map((f) => ({ [f]: { contains: q, mode: "insensitive" } })) }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: {
      id: true,
      name: true,
      email: true,
      mobile: true,
      ownerVerified: true,
      blocked: true,
      source: true,
      passwordHash: true,
      createdAt: true,
      properties: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          slug: true,
          title: true,
          city: true,
          locality: true,
          status: true,
          plan: true,
          planExpiresAt: true,
          totalBeds: true,
          availableBeds: true,
          ownerTotalPgs: true,
          _count: { select: { inquiries: true } },
        },
      },
    },
  });

  return jsonOk({
    owners: owners.map(({ passwordHash, properties, ...o }) => ({
      ...o,
      hasPassword: Boolean(passwordHash),
      // Bulk-imported owners get a placeholder email until they sign up themselves.
      email: o.email.endsWith(".invalid") ? null : o.email,
      properties: properties.map(({ _count, ...p }) => ({ ...p, planActive: isPlanActive(p), leadCount: _count.inquiries })),
    })),
  });
}
