import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { decideApprovalRequest } from "@/lib/listing-actions";

const schema = z.object({
  decision: z.enum(["approve", "decline"]),
  note: z.string().trim().max(300).optional(),
});

/** Super Admin approves (the action is carried out) or declines a staff request. */
export async function PATCH(request, { params }) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Only the Super Admin can decide requests.", 403);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError("Invalid request");

  const result = await decideApprovalRequest(admin, id, parsed.data);
  if (result.error) return jsonError(result.error, result.status);
  return jsonOk({ request: result.request });
}
