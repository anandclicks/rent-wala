"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api, formatDate } from "@/lib/client-api";

function Stat({ label, value, tone = "text-ink" }) {
  return (
    <div className="card p-4">
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </div>
  );
}

function Row({ p, onSaved }) {
  const [rooms, setRooms] = useState(p.availableRooms ?? "");
  const [beds, setBeds] = useState(p.availableBeds ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const dirty = String(rooms) !== String(p.availableRooms ?? "") || String(beds) !== String(p.availableBeds ?? "");

  const save = async () => {
    setSaving(true);
    setErr("");
    try {
      await api(`/api/admin/properties/${p.id}`, {
        method: "PUT",
        body: {
          ...(p.totalRooms != null && rooms !== "" ? { availableRooms: Number(rooms) } : {}),
          ...(p.totalBeds != null && beds !== "" ? { availableBeds: Number(beds) } : {}),
        },
      });
      onSaved();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const occRooms = p.availableRooms != null && p.totalRooms != null ? p.totalRooms - p.availableRooms : null;
  const occBeds = p.availableBeds != null && p.totalBeds != null ? p.totalBeds - p.availableBeds : null;

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-ink">{p.title}</p>
          <p className="text-xs text-muted">
            {p.locality}, {p.city}
            {p.ownerName ? ` · Owner: ${p.ownerName}` : ""}
            {p.occupancyUpdatedAt ? ` · updated ${formatDate(p.occupancyUpdatedAt)}` : " · not updated yet"}
          </p>
        </div>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Rooms</p>
          <p className="mt-0.5 text-sm text-ink">
            Total {p.totalRooms ?? "-"} · Occupied {occRooms ?? "-"} · Vacant {p.availableRooms ?? "-"}
          </p>
          {p.totalRooms != null && (
            <label className="mt-1.5 block text-xs text-muted">
              Vacant rooms now
              <input type="number" min={0} max={p.totalRooms} value={rooms} onChange={(e) => setRooms(e.target.value)} className="input mt-1 h-9 w-28 text-sm" />
            </label>
          )}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Beds</p>
          <p className="mt-0.5 text-sm text-ink">
            Total {p.totalBeds ?? "-"} · Occupied {occBeds ?? "-"} · Vacant {p.availableBeds ?? "-"}
          </p>
          {p.totalBeds != null && (
            <label className="mt-1.5 block text-xs text-muted">
              Vacant beds now
              <input type="number" min={0} max={p.totalBeds} value={beds} onChange={(e) => setBeds(e.target.value)} className="input mt-1 h-9 w-28 text-sm" />
            </label>
          )}
        </div>
      </div>
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" disabled={!dirty || saving} onClick={save} className="btn btn-primary h-9 px-4 text-sm disabled:opacity-50">
          Save
        </button>
        {saving && <Loader2 className="h-4 w-4 animate-spin text-brand" />}
      </div>
    </div>
  );
}

/** Total, vacant (khali) and occupied rooms and beds of every live listing; vacant counts can be updated here. */
export default function InventoryPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    api("/api/admin/inventory")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  if (error) return <p className="text-danger">{error}</p>;
  if (!data) return <p className="text-muted">Loading...</p>;
  const s = data.summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Rooms &amp; Beds</h1>
        <p className="mt-1 text-sm text-muted">
          {s.listings} live listings{s.notUpdated ? ` · ${s.notUpdated} not updated yet (vacant count is empty)` : ""}.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Total rooms" value={s.totalRooms} />
        <Stat label="Vacant rooms" value={s.vacantRooms} tone="text-brand" />
        <Stat label="Occupied rooms" value={s.occupiedRooms} tone="text-success" />
        <Stat label="Total beds" value={s.totalBeds} />
        <Stat label="Vacant beds" value={s.vacantBeds} tone="text-brand" />
        <Stat label="Occupied beds" value={s.occupiedBeds} tone="text-success" />
      </div>
      {data.listings.length === 0 ? (
        <p className="text-muted">No live listings with rooms or beds yet.</p>
      ) : (
        <div className="space-y-3">
          {data.listings.map((p) => (
            <Row key={p.id} p={p} onSaved={load} />
          ))}
        </div>
      )}
    </div>
  );
}
