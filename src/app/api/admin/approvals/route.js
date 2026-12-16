import { prisma } from "@/lib/db";
import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { jsonError, jsonOk } from "@/lib/api";

/**
 * Requests waiting for the Super Admin (and the recent decided ones).
 * Other staff only see the requests they made themselves.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return jsonError("Unauthorized", 401);
  const isSuper = !!(await requireAdmin());

  const requests = await prisma.approvalRequest.findMany({
    where: isSuper ? {} : { requestedById: user.id },
    orderBy: [{ createdAt: "desc" }],
    take: 200,
  });
  const pending = requests.filter((r) => r.status === "PENDING").length;
  return jsonOk({ requests, pending });
}
