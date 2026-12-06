import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { jsonError, jsonOk, parseBody } from "@/lib/api";
import { MAX_IMPORT_ROWS, duplicateKey, validateImportRow } from "@/lib/import";

const schema = z.object({ rows: z.array(z.record(z.string(), z.any())).min(1).max(MAX_IMPORT_ROWS) });

/** Check uploaded CSV rows without saving: each is valid, invalid (with reasons) or a duplicate. */
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) return jsonError("Unauthorized", 401);

  const parsed = schema.safeParse(await parseBody(request));
  if (!parsed.success) return jsonError(`Upload between 1 and ${MAX_IMPORT_ROWS} rows`);

  const existing = await prisma.property.findMany({ select: { title: true, locality: true, city: true } });
  const inDb = new Set(existing.map((p) => duplicateKey(p.title, p.locality, p.city)));
  const inFile = new Map();

  const results = parsed.data.rows.map((raw, index) => {
    const { errors, key } = validateImportRow(raw);
    if (errors.length) return { index, status: "invalid", errors };
    if (inDb.has(key)) return { index, status: "duplicate", errors: ["already on the site (same title, locality and city)"] };
    if (inFile.has(key)) return { index, status: "duplicate", errors: [`same as row ${inFile.get(key) + 2} in this file`] };
    inFile.set(key, index);
    return { index, status: "valid", errors: [] };
  });

  return jsonOk({
    results,
    summary: {
      valid: results.filter((r) => r.status === "valid").length,
      invalid: results.filter((r) => r.status === "invalid").length,
      duplicate: results.filter((r) => r.status === "duplicate").length,
    },
  });
}
