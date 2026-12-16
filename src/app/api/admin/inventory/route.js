import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

/**
 * Rooms and beds of every live listing that has them: total, vacant (khali) and occupied.
 * Where the team has not entered the vacant count yet, the listing counts as "not updated".
 */
export async function GET() {
  const staff = await requireStaff("inventory:edit");
  if (!staff) return jsonError("Unauthorized", 401);

  const rows = await prisma.property.findMany({
    where: { status: "PUBLISHED", OR: [{ totalBeds: { not: null } }, { totalRooms: { not: null } }] },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      title: true,
      locality: true,
      city: true,
      ownerName: true,
      totalRooms: true,
      totalBeds: true,
      availableRooms: true,
      availableBeds: true,
      occupancyUpdatedAt: true,
    },
  });

  const sum = (key) => rows.reduce((n, r) => n + (r[key] || 0), 0);
  const known = rows.filter((r) => r.availableBeds != null || r.availableRooms != null);
  const summary = {
    listings: rows.length,
    notUpdated: rows.length - known.length,
    totalRooms: sum("totalRooms"),
    vacantRooms: sum("availableRooms"),
    totalBeds: sum("totalBeds"),
    vacantBeds: sum("availableBeds"),
  };
  summary.occupiedRooms = Math.max(0, known.reduce((n, r) => n + (r.availableRooms != null ? (r.totalRooms || 0) - r.availableRooms : 0), 0));
  summary.occupiedBeds = Math.max(0, known.reduce((n, r) => n + (r.availableBeds != null ? (r.totalBeds || 0) - r.availableBeds : 0), 0));
  return jsonOk({ listings: rows, summary });
}
