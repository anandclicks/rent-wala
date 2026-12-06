import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { slugify } from "@/lib/property-utils";
import { IMPORT_CHUNK, duplicateKey, validateImportRow } from "@/lib/import";
import { refreshSiteListings } from "@/lib/listed-properties";
import { logActivity } from "@/lib/activity";
import { STAFF_ROLES } from "@/lib/roles";

const schema = z.object({
  rows: z.array(z.object({ index: z.number().int().min(0), data: z.record(z.string(), z.any()) })).min(1).max(IMPORT_CHUNK),
  publish: z.boolean().default(true),
});

/** The owner account for this mobile number, created (source "import", not verified) if needed. */
async function ownerFor({ name, mobile, email }) {
  const found = await prisma.user.findUnique({ where: { mobile } });
  if (found) {
    if (STAFF_ROLES.includes(found.role)) throw new Error("owner_mobile belongs to a team account");
    if (found.role !== "OWNER") return prisma.user.update({ where: { id: found.id }, data: { role: "OWNER" } });
    return found;
  }
  const emailFree = email && !(await prisma.user.findUnique({ where: { email }, select: { id: true } }));
  return prisma.user.create({
    data: {
      name: name || "PG owner",
      mobile,
      email: emailFree ? email : `owner-${mobile}@import.propertyrentwala.invalid`,
      role: "OWNER",
      source: "import",
    },
  });
}

/** Save up to 25 checked rows. Each row succeeds or fails on its own; failures come back with a reason. */
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(`Send between 1 and ${IMPORT_CHUNK} rows at a time`);
  const { rows, publish } = parsed.data;

  const existing = await prisma.property.findMany({ select: { title: true, locality: true, city: true } });
  const taken = new Set(existing.map((p) => duplicateKey(p.title, p.locality, p.city)));

  const results = [];
  let created = 0;
  for (const { index, data: raw } of rows) {
    const { errors, key, data } = validateImportRow(raw);
    if (errors.length) {
      results.push({ index, ok: false, error: errors.join("; ") });
      continue;
    }
    if (taken.has(key)) {
      results.push({ index, ok: false, error: "duplicate: already on the site" });
      continue;
    }
    try {
      const owner = await ownerFor(data.owner);
      let slug = slugify(`${data.property.title}-${data.property.locality}-${data.property.city}`);
      if (await prisma.property.findUnique({ where: { slug }, select: { id: true } })) {
        slug = `${slug}-${Date.now().toString(36)}${index}`;
      }
      const property = await prisma.property.create({
        data: {
          ...data.property,
          slug,
          ownerId: owner.id,
          ownerName: owner.name,
          ownerMobile: owner.mobile,
          ownerEmail: owner.email.endsWith(".invalid") ? null : owner.email,
          status: publish ? "PUBLISHED" : "PENDING",
          verified: false,
        },
        select: { id: true },
      });
      taken.add(key);
      created++;
      results.push({ index, ok: true, id: property.id });
    } catch (err) {
      results.push({ index, ok: false, error: err.message?.split("\n").pop() || "could not save" });
    }
  }

  if (created) {
    await logActivity(admin, "import.saved", "Property", null, { created, failed: rows.length - created, publish });
    if (publish) refreshSiteListings();
  }
  return jsonOk({ results, created });
}
