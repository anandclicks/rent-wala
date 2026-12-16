import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { approveListing, createApprovalRequest, listingActionMode, rejectListing } from "@/lib/listing-actions";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3, "Write the reason for the owner").max(500) }),
]);

/**
 * Approve a listing (goes live, marked verified) or reject it with a reason the owner sees.
 * Super Admin and Secondary Admin do it straight away; a Manager's action becomes a request the
 * Super Admin has to confirm.
 */
export async function POST(request, { params }) {
  const user = await getCurrentUser();
  if (!user || !isStaff(user.role)) return jsonError("Unauthorized", 401);

  const { id } = await params;
  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(parsed.error.issues?.[0]?.message || "Invalid request");
  const body = parsed.data;

  const action = body.action === "approve" ? "APPROVE_LISTING" : "REJECT_LISTING";
  const mode = listingActionMode(user.role, action);
  if (mode === "none") return jsonError("Your role cannot do this.", 403);

  if (mode === "request") {
    const r = await createApprovalRequest(user, { action, propertyId: id, reason: body.reason });
    if (r.error) return jsonError(r.error, r.status);
    return jsonOk({ pending: true, message: "Sent to the Super Admin for approval." });
  }

  const result = body.action === "approve" ? await approveListing(user, id) : await rejectListing(user, id, body.reason);
  if (result.error) return jsonError(result.error, result.status);
  return jsonOk({ property: result.property });
}
