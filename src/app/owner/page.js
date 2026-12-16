"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BedDouble,
  CircleAlert,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Inbox,
  Loader2,
  LockKeyhole,
  LogOut,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import PaidPlanOffer from "@/components/PaidPlanOffer";
import { confirmAction } from "@/components/ConfirmDialog";
import { api, formatDate, rupees } from "@/lib/client-api";

const STATUS = {
  DRAFT: { label: "Waiting for approval", className: "bg-brand-soft text-brand-dark" },
  PENDING: { label: "Waiting for approval", className: "bg-brand-soft text-brand-dark" },
  PUBLISHED: { label: "Live", className: "bg-success/10 text-success" },
  REJECTED: { label: "Rejected", className: "bg-danger/10 text-danger" },
  DELISTED: { label: "De-listed", className: "bg-surface text-muted ring-1 ring-line" },
};

const LEAD_STATUS = {
  NEW: "New",
  CALLED: "Contacted",
  VISITED: "Visited",
  BOOKED: "Booked",
  CLOSED: "Closed",
  LOST: "Not interested",
};

/** Owner dashboard: own listings (status, plan, occupancy) and the leads on them. */
export default function OwnerDashboard() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [listings, setListings] = useState(null);
  const [leads, setLeads] = useState(null);
  const [money, setMoney] = useState({ totals: { bookings: 0, pendingBookings: 0, booked: 0, received: 0, due: 0 }, byProperty: {} });
  const [tab, setTab] = useState("properties");
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      api("/api/auth/me")
        .catch(() => ({}))
        .then((m) => {
          if (!m.user || !["OWNER", "USER"].includes(m.user.role)) {
            router.replace("/owner/login");
            return;
          }
          setMe(m.user);
          return Promise.all([
            api("/api/listings").catch(() => ({ listings: [] })),
            api("/api/owner/leads").catch(() => ({ leads: [] })),
            api("/api/owner/earnings").catch(() => null),
          ]).then(([l, ld, em]) => {
            if (em?.totals) setMoney(em);
            setListings(l.listings || []);
            setLeads(ld.leads || []);
          });
        }),
    [router]
  );

  useEffect(() => {
    load();
  }, [load]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/owner/login");
  };

  const act = async (listing, body, ask) => {
    if (ask && !(await confirmAction(ask))) return;
    setError("");
    try {
      await api(`/api/listings/${listing.id}`, { method: "PATCH", body });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (listing) => {
    const ok = await confirmAction({
      title: "Delete this listing?",
      message: `"${listing.title}" and its leads are deleted for good. This cannot be undone. To hide it for a while, de-list it instead.`,
      confirmLabel: "Delete for good",
      tone: "danger",
    });
    if (!ok) return;
    setError("");
    try {
      await api(`/api/listings/${listing.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (!me || !listings || !leads) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const t = money.totals;
  const sum = (key) => listings.reduce((n, l) => n + (l[key] || 0), 0);
  const known = listings.filter((l) => l.availableBeds != null);
  const totalBeds = sum("totalBeds");
  const vacantBeds = known.reduce((n, l) => n + l.availableBeds, 0);
  const filledBeds = known.reduce((n, l) => n + ((l.totalBeds || 0) - l.availableBeds), 0);
  const live = listings.filter((l) => l.status === "PUBLISHED").length;
  const waiting = listings.filter((l) => ["PENDING", "DRAFT"].includes(l.status)).length;
  const paid = listings.filter((l) => l.planActive).length;

  return (
    <main className="container-page max-w-5xl space-y-6 py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand">Owner dashboard</p>
          <h1 className="text-2xl font-bold text-ink">Hello, {me.name || "owner"}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/" target="_blank" rel="noopener" className="btn btn-outline btn-sm">
            <ExternalLink className="h-4 w-4" /> Open website
          </Link>
          <Link href="/list-your-property" className="btn btn-primary btn-sm">
            <Plus className="h-4 w-4" /> List a property
          </Link>
          <button type="button" onClick={logout} className="btn btn-outline btn-sm">
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Properties", listings.length],
          ["Live", live],
          ["Waiting for approval", waiting],
          ["Leads", leads.length],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="text-2xl font-extrabold text-ink">{value}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>

      {totalBeds > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[
            ["Total beds", totalBeds, "text-ink"],
            ["Beds filled", known.length ? filledBeds : "—", "text-success"],
            ["Beds vacant", known.length ? vacantBeds : "—", "text-brand"],
          ].map(([label, value, tone]) => (
            <div key={label} className="card p-4">
              <p className={`text-xl font-extrabold sm:text-2xl ${tone}`}>{value}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Bookings", t.bookings, "text-ink", `${t.pendingBookings} pending`],
          ["Total booked", rupees(t.booked), "text-ink", ""],
          ["Funds received", rupees(t.received), "text-success", ""],
          ["Due from customers", rupees(t.due), t.due > 0 ? "text-danger" : "text-ink", ""],
        ].map(([label, value, tone, sub]) => (
          <div key={label} className="card p-4">
            <p className={`text-xl font-extrabold sm:text-2xl ${tone}`}>{value}</p>
            <p className="text-xs text-muted">{label}</p>
            {sub && <p className="mt-0.5 text-[11px] font-semibold text-brand">{sub}</p>}
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <button type="button" onClick={() => setTab("properties")} className={`chip ${tab === "properties" ? "chip-active" : ""}`}>
          My properties ({listings.length})
        </button>
        <button type="button" onClick={() => setTab("leads")} className={`chip ${tab === "leads" ? "chip-active" : ""}`}>
          Leads ({leads.length})
        </button>
      </div>

      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{error}</p>}

      {tab === "properties" ? (
        <div className="space-y-4">
          {listings.length === 0 && (
            <div className="card p-8 text-center">
              <p className="font-semibold text-ink">No properties yet</p>
              <p className="mt-1 text-sm text-muted">List your first property for free. Our team approves it within 24 hours.</p>
              <Link href="/list-your-property" className="btn btn-primary mt-4">
                List a property
              </Link>
            </div>
          )}
          {listings.map((l) => (
            <ListingCard key={l.id} listing={l} money={money.byProperty[l.id]} onAction={act} onDelete={remove} onReload={load} />
          ))}
          {paid === 0 && listings.length > 0 && (
            <p className="text-center text-xs text-muted">
              Want our sales team to fill your rooms? Use <span className="font-semibold">Go Paid</span> on any property.
            </p>
          )}
        </div>
      ) : (
        <LeadsList leads={leads} />
      )}
    </main>
  );
}

function ListingCard({ listing: l, money, onAction, onDelete, onReload }) {
  const status = STATUS[l.status] || { label: l.status, className: "bg-surface text-muted" };
  const image = l.images?.[0] || "/logo-brand-v3.png";

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" className="h-28 w-full shrink-0 rounded-lg bg-surface object-cover sm:w-40" />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-ink">{l.title}</h2>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}>{status.label}</span>
          </div>
          <p className="text-sm text-muted">
            {l.locality}, {l.city} · {rupees(l.price)}
            {l.listingType === "RENT" ? "/month" : ""}
            {l.totalBeds ? ` · ${l.totalBeds} beds` : ""}
          </p>
          <p className="flex items-center gap-1 text-xs text-muted">
            <Inbox className="h-3.5 w-3.5" /> {l.leadCount} lead{l.leadCount === 1 ? "" : "s"} · listed {formatDate(l.createdAt)}
          </p>

          {["PENDING", "DRAFT"].includes(l.status) && (
            <p className="flex items-start gap-1.5 text-xs text-muted">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Our team checks new listings within 24 hours.
            </p>
          )}
          {l.status === "REJECTED" && (
            <div className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
              <p className="flex items-center gap-1.5 font-semibold">
                <CircleAlert className="h-4 w-4" /> Not approved
              </p>
              <p className="mt-0.5">{l.rejectionReason || "Please check your details and photos."}</p>
              <p className="mt-1 text-xs">Edit the listing and save it to send it for approval again.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {l.planActive ? (
              <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success">
                Paid plan · till {formatDate(l.planExpiresAt)}
              </span>
            ) : (
              <PaidPlanOffer listing={l} onChange={onReload} compact />
            )}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-sm font-semibold">
            {l.status === "PUBLISHED" && (
              <Link href={`/property/${l.slug}`} target="_blank" className="link">
                <Eye className="h-4 w-4" /> View
              </Link>
            )}
            <Link href={`/owner/listings/${l.id}/edit`} className="link">
              <Pencil className="h-4 w-4" /> Edit
            </Link>
            {["PUBLISHED", "PENDING", "DRAFT"].includes(l.status) && (
              <button
                type="button"
                className="link"
                onClick={() =>
                  onAction(
                    l,
                    { action: "delist" },
                    {
                      title: "De-list this listing?",
                      message: `"${l.title}" will be hidden from the site and stop getting new leads. You can list it again any time.`,
                      confirmLabel: "De-list",
                      tone: "danger",
                    }
                  )
                }
              >
                <EyeOff className="h-4 w-4" /> De-list
              </button>
            )}
            {l.status === "DELISTED" && (
              <button type="button" className="link" onClick={() =>
                  onAction(
                    l,
                    { action: "relist" },
                    {
                      title: "List it again?",
                      message: l.verified
                        ? `"${l.title}" goes back live on the site straight away.`
                        : `"${l.title}" goes to our team for approval, then back on the site.`,
                      confirmLabel: "List again",
                    }
                  )
                }
              >
                <RotateCcw className="h-4 w-4" /> List again
              </button>
            )}
            <button type="button" className="inline-flex items-center gap-1 text-danger" onClick={() => onDelete(l)}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          </div>
        </div>
      </div>

      <Money money={money} />

      {(l.totalBeds || l.category === "PG") && <Occupancy listing={l} onAction={onAction} onReload={onReload} />}
    </section>
  );
}

/** Bookings and money for this one property: booked, pending, received and due. */
function Money({ money }) {
  const [open, setOpen] = useState(false);
  const m = money || { bookings: 0, pendingBookings: 0, booked: 0, received: 0, due: 0, list: [] };
  return (
    <div className="border-t border-line px-4 py-3">
      <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
        <div>
          <p className="text-lg font-extrabold text-ink">{m.bookings}</p>
          <p className="text-[11px] text-muted">Bookings{m.pendingBookings ? ` (${m.pendingBookings} pending)` : ""}</p>
        </div>
        <div>
          <p className="text-lg font-extrabold text-ink">{rupees(m.booked)}</p>
          <p className="text-[11px] text-muted">Booked</p>
        </div>
        <div>
          <p className="text-lg font-extrabold text-success">{rupees(m.received)}</p>
          <p className="text-[11px] text-muted">Received</p>
        </div>
        <div>
          <p className={`text-lg font-extrabold ${m.due > 0 ? "text-danger" : "text-ink"}`}>{rupees(m.due)}</p>
          <p className="text-[11px] text-muted">Due</p>
        </div>
      </div>
      {m.list.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen((v) => !v)} className="link mt-2 text-xs font-semibold">
            {open ? "Hide" : "Show"} booking details
          </button>
          {open && (
            <div className="mt-2 divide-y divide-line rounded-lg border border-line text-sm">
              {m.list.map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                  <span className="min-w-0 font-medium text-ink">
                    {b.customerName}
                    <span className="ml-2 text-xs font-normal text-muted">{formatDate(b.createdAt)}</span>
                  </span>
                  <span className="text-xs text-muted">
                    {rupees(b.amount)} · got <span className="font-semibold text-success">{rupees(b.received)}</span> · due{" "}
                    <span className={b.due > 0 ? "font-semibold text-danger" : ""}>{rupees(b.due)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Rooms filled / vacant: a paid-plan feature. Free owners see a locked card. */
function Occupancy({ listing: l, onAction, onReload }) {
  const [vacant, setVacant] = useState(l.availableBeds ?? "");
  const [saving, setSaving] = useState(false);

  const total = l.totalBeds || 0;
  const free = l.availableBeds;
  const occupied = free == null ? null : total - free;
  const rooms = l.totalRooms || 0;
  const freeRooms = l.availableRooms;
  const occupiedRooms = freeRooms == null ? null : rooms - freeRooms;
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    await onAction(l, { action: "occupancy", availableBeds: Number(vacant) });
    setSaving(false);
  };

  return (
    <form onSubmit={save} className="grid gap-3 border-t border-line bg-surface px-4 py-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <div className={`grid gap-3 text-center ${rooms ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-3"}`}>
        {rooms > 0 && (
          <>
            <div>
              <p className="text-xl font-extrabold text-ink">{rooms}</p>
              <p className="text-[11px] text-muted">Total rooms</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-success">{occupiedRooms ?? "—"}</p>
              <p className="text-[11px] text-muted">Rooms filled</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-brand">{freeRooms ?? "—"}</p>
              <p className="text-[11px] text-muted">Rooms vacant</p>
            </div>
          </>
        )}
        <div>
          <p className="text-xl font-extrabold text-ink">{total || "—"}</p>
          <p className="text-[11px] text-muted">Total beds</p>
        </div>
        <div>
          <p className="text-xl font-extrabold text-success">{occupied ?? "—"}</p>
          <p className="text-[11px] text-muted">Beds filled</p>
        </div>
        <div>
          <p className="text-xl font-extrabold text-brand">{free ?? "—"}</p>
          <p className="text-[11px] text-muted">Beds vacant</p>
        </div>
      </div>
      {l.planActive && total > 0 && (
        <div className="flex items-end gap-2">
          <label className="block">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-muted">
              <BedDouble className="h-3.5 w-3.5" /> Vacant beds now
            </span>
            <input
              type="number"
              min={0}
              max={total}
              required
              value={vacant}
              onChange={(e) => setVacant(e.target.value)}
              className="input mt-1 h-9 w-28 text-sm"
            />
          </label>
          <button type="submit" disabled={saving} className="btn btn-primary btn-sm h-9">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
          </button>
        </div>
      )}
      <p className="text-[11px] text-muted sm:col-span-2">
        {l.occupancyUpdatedAt ? `Updated ${formatDate(l.occupancyUpdatedAt, true)}` : "Our team will update filled / vacant beds soon."}
      </p>
    </form>
  );
}

function LeadsList({ leads }) {
  if (!leads.length) {
    return (
      <div className="card p-8 text-center text-sm text-muted">
        No leads yet. When a customer enquires about your property, it shows up here.
      </div>
    );
  }
  return (
    <div className="card divide-y divide-line">
      {leads.map((lead) => (
        <div key={lead.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="font-semibold text-ink">{lead.name}</p>
            <p className="text-xs text-muted">
              {lead.property.title} · {formatDate(lead.createdAt, true)}
            </p>
            {lead.message && <p className="mt-1 text-sm text-ink">&ldquo;{lead.message}&rdquo;</p>}
            {lead.hidden && (
              <p className="mt-1 text-xs text-muted">Customer details are shown on the paid plan. Our team will follow up.</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="chip text-xs">{LEAD_STATUS[lead.status] || lead.status}</span>
            {lead.mobile && (
              <a href={`tel:+91${lead.mobile}`} className="link text-sm">
                <Phone className="h-3.5 w-3.5" /> +91 {lead.mobile}
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
