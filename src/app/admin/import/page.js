"use client";

import { useState } from "react";
import { Download, FileUp, Loader2 } from "lucide-react";
import { api } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";
import { csvToObjects, downloadCsv, toCsv } from "@/lib/csv";

// Keep in step with IMPORT_COLUMNS in lib/import.js (the server re-checks every row).
const COLUMNS = [
  "title", "type", "deal", "city", "locality", "address", "pincode", "price", "pg_for",
  "single_price", "double_price", "triple_price", "four_price", "five_price",
  "total_rooms", "total_beds", "furnishing", "amenities", "images", "description",
  "owner_name", "owner_mobile", "owner_email",
];
const CHUNK = 25;
const MAX_ROWS = 2000;

const EXAMPLES = [
  ["Shree Balaji Boys PG", "pg", "rent", "Noida", "Sector 62", "C-45, Sector 62", "201309", "", "Boys", "12000", "8500", "7000", "", "", "20", "48", "Fully Furnished", "Wi-Fi; AC; Meals Included; Laundry", "", "Near metro station, 3 meals included.", "Ramesh Kumar", "9876500001", ""],
  ["Green Nest Girls PG", "pg", "rent", "Greater Noida", "Knowledge Park 2", "Plot 7, KP-2", "201310", "", "Girls", "", "9000", "7500", "6500", "", "15", "45", "Fully Furnished", "Wi-Fi; CCTV; Housekeeping", "https://example.com/photo1.jpg; https://example.com/photo2.jpg", "", "Sunita Sharma", "9876500002", "sunita@example.com"],
];

const STATUS_STYLE = {
  valid: "bg-success/10 text-success",
  invalid: "bg-danger/10 text-danger",
  duplicate: "bg-brand-soft text-brand-dark",
  saved: "bg-success/10 text-success",
  failed: "bg-danger/10 text-danger",
};

/** Bulk import of PGs / properties from a CSV file: template → upload → preview → save in chunks. */
export default function AdminImportPage() {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [results, setResults] = useState(null); // [{ index, status, errors }]
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(null); // { done, total, created }
  const [view, setView] = useState("all");
  const [error, setError] = useState("");

  const reset = () => {
    setRows([]);
    setResults(null);
    setProgress(null);
    setError("");
    setView("all");
  };

  const onFile = async (file) => {
    reset();
    if (!file) return;
    setFileName(file.name);
    const parsed = csvToObjects(await file.text());
    if (!parsed.length) return setError("The file has no rows. Use the template.");
    if (!("title" in parsed[0]) || !("owner_mobile" in parsed[0])) {
      return setError("Columns not recognised. The first row must be the template's header (title, type, … owner_mobile).");
    }
    if (parsed.length > MAX_ROWS) return setError(`At most ${MAX_ROWS} rows per file. Split the file and import each part.`);
    setRows(parsed);
    setBusy("preview");
    try {
      const d = await api("/api/admin/import/preview", { method: "POST", body: { rows: parsed } });
      setResults(d.results);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const confirmImport = async () => {
    const valid = results.filter((r) => r.status === "valid");
    if (!valid.length) return;
    const ok = await confirmAction({
      title: `Import ${valid.length} propert${valid.length === 1 ? "y" : "ies"}?`,
      message: publish
        ? "They go live on the site straight away. Rows with errors or duplicates are skipped."
        : "They are saved as waiting for review. Rows with errors or duplicates are skipped.",
      confirmLabel: publish ? "Import and publish" : "Import",
    });
    if (!ok) return;
    setBusy("commit");
    setError("");
    const next = [...results];
    let created = 0;
    setProgress({ done: 0, total: valid.length, created: 0 });
    for (let i = 0; i < valid.length; i += CHUNK) {
      const chunk = valid.slice(i, i + CHUNK);
      try {
        const d = await api("/api/admin/import/commit", {
          method: "POST",
          body: { publish, rows: chunk.map((r) => ({ index: r.index, data: rows[r.index] })) },
        });
        for (const r of d.results) next[r.index] = { index: r.index, status: r.ok ? "saved" : "failed", errors: r.ok ? [] : [r.error] };
        created += d.created;
      } catch (err) {
        for (const r of chunk) next[r.index] = { index: r.index, status: "failed", errors: [err.message] };
      }
      setResults([...next]);
      setProgress({ done: Math.min(i + CHUNK, valid.length), total: valid.length, created });
    }
    setBusy("");
  };

  const failed = (results || []).filter((r) => ["invalid", "duplicate", "failed"].includes(r.status));
  const downloadFailed = () =>
    downloadCsv(
      `failed-rows-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv([...COLUMNS, "error"], failed.map((r) => [...COLUMNS.map((c) => rows[r.index]?.[c] ?? ""), r.errors.join("; ")]))
    );

  const count = (s) => (results || []).filter((r) => r.status === s).length;
  const shown = (results || []).filter((r) => view === "all" || r.status === view);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Bulk Import</h1>
        <p className="mt-1 text-sm text-muted">
          Add many PGs at once from a CSV (Excel → Save As → CSV). Each owner is matched by mobile number; new owners are created
          (not verified) and can claim their account later by signing up with the same mobile. Rows with the same title,
          locality and city as an existing listing are skipped as duplicates. Rows without photos show a placeholder image.
        </p>
      </div>

      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => downloadCsv("property-import-template.csv", toCsv(COLUMNS, EXAMPLES))} className="btn btn-outline btn-sm">
            <Download className="h-4 w-4" /> Download CSV template
          </button>
          <label className="btn btn-primary btn-sm cursor-pointer">
            <FileUp className="h-4 w-4" /> {fileName ? "Choose another file" : "Upload CSV"}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} disabled={!!busy} />
          </label>
          {fileName && <span className="text-sm text-muted">{fileName} · {rows.length} rows</span>}
        </div>
        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold text-ink">Column guide</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><b>type</b>: pg, room, flat, villa, house, land, office, coworking or commercial (blank = pg). <b>deal</b>: rent or sell (blank = rent).</li>
            <li><b>title, city, locality, owner_mobile</b> are required. pincode is optional (6 digits).</li>
            <li>PGs: fill any of <b>single_price … five_price</b> (rent per bed); <b>price</b> is used for other types.</li>
            <li><b>amenities</b> and <b>images</b>: separate several with a semicolon ( ; ). Images must be full https:// links.</li>
            <li><b>pg_for</b>: Boys, Girls or Unisex.</li>
          </ul>
        </details>
      </div>

      {busy === "preview" && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Checking rows...
        </p>
      )}
      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      {results && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              ["all", `All (${results.length})`],
              ["valid", `Ready (${count("valid")})`],
              ["invalid", `Invalid (${count("invalid")})`],
              ["duplicate", `Duplicate (${count("duplicate")})`],
              ...(progress ? [["saved", `Saved (${count("saved")})`], ["failed", `Failed (${count("failed")})`]] : []),
            ].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setView(k)} className={`chip ${view === k ? "chip-active" : ""}`}>
                {label}
              </button>
            ))}
          </div>

          <div className="card flex flex-wrap items-center gap-4 p-4">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} disabled={!!busy} />
              Put them live straight away (untick to send them to “Needs review”)
            </label>
            <button type="button" onClick={confirmImport} disabled={!!busy || !count("valid")} className="btn btn-primary btn-sm">
              {busy === "commit" && <Loader2 className="h-4 w-4 animate-spin" />} Import {count("valid")} ready rows
            </button>
            {failed.length > 0 && (
              <button type="button" onClick={downloadFailed} disabled={!!busy} className="btn btn-outline btn-sm">
                <Download className="h-4 w-4" /> Download {failed.length} failed rows
              </button>
            )}
            {progress && (
              <div className="w-full">
                <div className="h-2 overflow-hidden rounded-full bg-surface">
                  <div className="h-full bg-brand transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted">
                  {progress.done} of {progress.total} sent · {progress.created} saved
                </p>
              </div>
            )}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Place</th>
                  <th className="px-3 py-2">Owner</th>
                  <th className="px-3 py-2">Result</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 300).map((r) => {
                  const row = rows[r.index];
                  return (
                    <tr key={r.index} className="border-b border-line align-top last:border-0">
                      <td className="px-3 py-2 text-muted">{r.index + 2}</td>
                      <td className="px-3 py-2 text-ink">{row.title}</td>
                      <td className="px-3 py-2 text-muted">{[row.locality, row.city].filter(Boolean).join(", ")}</td>
                      <td className="px-3 py-2 text-muted">{[row.owner_name, row.owner_mobile].filter(Boolean).join(" · ")}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                        {r.errors.length > 0 && <p className="mt-1 text-xs text-danger">{r.errors.join("; ")}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {shown.length > 300 && <p className="px-3 py-2 text-xs text-muted">Showing the first 300 of {shown.length} rows.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
