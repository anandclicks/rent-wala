"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import PhotoUploader from "@/components/PhotoUploader";
import { confirmAction } from "@/components/ConfirmDialog";
import { AMENITIES, PG_AMENITIES, PG_PHOTO_SECTIONS } from "@/components/ListPropertyForm";
import { SHARING_LABELS } from "@/data/categories";
import { api, useSiteSettings } from "@/lib/client-api";

/** Owner edits price, beds, amenities, photos and text of one of their listings. */
export default function EditListingPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const settings = useSiteSettings();
  const [listing, setListing] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api(`/api/listings/${id}`)
      .then(({ listing: l }) => {
        setListing(l);
        const byType = Object.fromEntries((l.roomOptions || []).map((r) => [r.sharing, r]));
        setForm({
          title: l.title,
          description: l.description,
          price: l.price,
          amenities: l.amenities || [],
          rooms: Object.fromEntries(
            Object.keys(SHARING_LABELS).map((s) => [
              s,
              { on: Boolean(byType[s]), rooms: byType[s]?.rooms ?? "", price: byType[s]?.price ?? "" },
            ])
          ),
          photos: {
            building: l.photoSections?.building || [],
            rooms: l.photoSections?.rooms || [],
            common: l.photoSections?.common || [],
          },
        });
      })
      .catch((err) => (err.status === 401 ? router.replace("/owner/login") : setError(err.message)));
  }, [id, router]);

  if (!form) {
    return (
      <main className="container-page flex min-h-[50vh] items-center justify-center text-muted">
        {error ? <p className="text-danger">{error}</p> : <Loader2 className="h-5 w-5 animate-spin" />}
      </main>
    );
  }

  const isPg = listing.category === "PG";
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setRoom = (s, k, v) => setForm((f) => ({ ...f, rooms: { ...f.rooms, [s]: { ...f.rooms[s], [k]: v } } }));
  const toggleAmenity = (a) =>
    set("amenities", form.amenities.includes(a) ? form.amenities.filter((x) => x !== a) : [...form.amenities, a]);
  const amenityChoices = [...new Set([...(isPg ? PG_AMENITIES : AMENITIES), ...form.amenities])];
  const goesForApproval = listing.status === "REJECTED" || (listing.status === "PUBLISHED" && settings?.reApprovalOnEdit !== false);

  const save = async (e) => {
    e.preventDefault();
    if (
      goesForApproval &&
      !(await confirmAction({
        title: "Send changes for approval?",
        message:
          listing.status === "PUBLISHED"
            ? "Your listing comes off the site until our team checks the changes (usually within 24 hours)."
            : "Our team checks the listing again before it goes live (usually within 24 hours).",
        confirmLabel: "Save and send",
      }))
    )
      return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/listings/${id}`, {
        method: "PUT",
        body: {
          title: form.title,
          description: form.description,
          price: form.price,
          amenities: form.amenities,
          photos: form.photos,
          roomTypes: Object.entries(form.rooms)
            .filter(([, r]) => r.on)
            .map(([sharing, r]) => ({ sharing, rooms: r.rooms, price: r.price })),
        },
      });
      router.push("/owner");
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <main className="container-page max-w-3xl py-8">
      <Link href="/owner" className="link text-sm">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>
      <h1 className="mt-3 text-2xl font-bold text-ink">Edit listing</h1>
      {listing.status === "REJECTED" && listing.rejectionReason && (
        <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="font-semibold">Team&apos;s note:</span> {listing.rejectionReason}
        </p>
      )}

      <form onSubmit={save} className="mt-6 space-y-6">
        <div className="card space-y-4 p-5">
          <label className="block">
            <span className="label">Property name</span>
            <input className="input" required value={form.title} onChange={(e) => set("title", e.target.value)} />
          </label>
          {!isPg && (
            <label className="block">
              <span className="label">{listing.listingType === "SELL" ? "Price (₹)" : "Rent per month (₹)"}</span>
              <input
                className="input"
                type="number"
                min={1}
                required
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
              />
            </label>
          )}
          <label className="block">
            <span className="label">Description</span>
            <textarea className="input min-h-28" value={form.description} onChange={(e) => set("description", e.target.value)} />
          </label>
        </div>

        {isPg && (
          <div className="card space-y-3 p-5">
            <p className="font-semibold text-ink">Beds and rent</p>
            {Object.entries(SHARING_LABELS).map(([s, label]) => {
              const r = form.rooms[s];
              return (
                <div key={s} className="grid items-center gap-2 sm:grid-cols-[180px_1fr_1fr]">
                  <label className="flex items-center gap-2 text-sm font-medium text-ink">
                    <input type="checkbox" checked={r.on} onChange={(e) => setRoom(s, "on", e.target.checked)} />
                    {label}
                  </label>
                  {r.on && (
                    <>
                      <input
                        className="input h-10 text-sm"
                        type="number"
                        min={1}
                        placeholder="Number of rooms"
                        value={r.rooms}
                        onChange={(e) => setRoom(s, "rooms", e.target.value)}
                      />
                      <input
                        className="input h-10 text-sm"
                        type="number"
                        min={1}
                        placeholder="Rent per bed (₹/month)"
                        value={r.price}
                        onChange={(e) => setRoom(s, "price", e.target.value)}
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="card p-5">
          <p className="font-semibold text-ink">Amenities</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {amenityChoices.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => toggleAmenity(a)}
                className={`chip ${form.amenities.includes(a) ? "chip-active" : ""}`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <div className="card space-y-5 p-5">
          {isPg ? (
            PG_PHOTO_SECTIONS.map((sec) => (
              <PhotoUploader
                key={sec.key}
                title={sec.title}
                hint={sec.hint}
                max={sec.key === "rooms" ? 10 : 6}
                showCover={false}
                value={form.photos[sec.key]}
                onChange={(urls) => set("photos", { ...form.photos, [sec.key]: urls })}
              />
            ))
          ) : (
            <PhotoUploader
              title="Property photos"
              hint="first photo is the cover"
              value={form.photos.building}
              onChange={(urls) => set("photos", { ...form.photos, building: urls })}
            />
          )}
        </div>

        {goesForApproval && (
          <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-dark">
            After you save, our team checks the changes again before they go live (usually within 24 hours).
          </p>
        )}
        {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{error}</p>}
        <div className="flex gap-3">
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
          </button>
          <Link href="/owner" className="btn btn-outline">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
