import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

/** Latest activity (who changed what). ?entity=Property&entityId=... narrows it; ?before= pages back. */
export async function GET(request) {
  const staff = await requireStaff("activity:view");
  if (!staff) return jsonError("Unauthorized", 401);

  const params = new URL(request.url).searchParams;
  const entity = params.get("entity");
  const entityId = params.get("entityId");
  const before = params.get("before");
  const logs = await prisma.activityLog.findMany({
    where: {
      ...(entity ? { entity } : {}),
      ...(entityId ? { entityId } : {}),
      ...(before ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return jsonOk({ logs });
}
