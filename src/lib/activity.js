import { prisma } from "@/lib/db";

/**
 * Record who changed what. Never throws: a failed log line must not fail the change itself.
 * `actor` is the signed-in user ({ id, name, email }) or null for the system.
 */
export async function logActivity(actor, action, entity, entityId, details) {
  try {
    await prisma.activityLog.create({
      data: {
        actorId: actor?.id || null,
        actorName: actor ? actor.name || actor.email || null : "System",
        action,
        entity,
        entityId: entityId || null,
        details: details ?? undefined,
      },
    });
  } catch (err) {
    console.error("Activity log failed", err.message);
  }
}
