import { expireLapsedPlans } from "@/lib/plans";
import { refreshSiteListings } from "@/lib/listed-properties";
import { logActivity } from "@/lib/activity";

/**
 * Daily job (vercel.json cron): paid plans past their expiry go back to FREE.
 * Vercel sends "Authorization: Bearer <CRON_SECRET>"; without CRON_SECRET set it is refused.
 */
export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const expired = await expireLapsedPlans();
  if (expired) {
    await logActivity(null, "plan.expired", "Property", null, { count: expired });
    refreshSiteListings();
  }
  return Response.json({ ok: true, expired });
}
