"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import PhotoUploader from "@/components/PhotoUploader";
import { confirmAction } from "@/components/ConfirmDialog";
import { AMENITIES, PG_AMENITIES, PG_SHARING } from "@/components/ListPropertyForm";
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
          totalRooms: l.totalRooms ?? "",
          totalBeds: l.totalBeds ?? "",
          prices: Object.fromEntries(PG_SHARING.map((k) => [k, byType[k]?.price ?? ""])),
          // One photo list: older listings kept building / rooms / common separately.
          photos: {
            building: [
              ...(l.photoSections?.building || []),
              ...(l.photoSections?.rooms || []),
              ...(l.photoSections?.common || []),
            ],
            rooms: [],
            common: [],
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
  const setPrice = (s, v) => setForm((f) => ({ ...f, prices: { ...f.prices, [s]: v } }));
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
          totalRooms: form.totalRooms,
          totalBeds: form.totalBeds,
          roomTypes: isPg
            ? PG_SHARING.filter((k) => Number(form.prices[k]) > 0).map((sharing) => ({ sharing, price: form.prices[sharing] }))
            : [],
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
          <div className="card space-y-4 p-5">
            <p className="font-semibold text-ink">Rooms, beds and rent</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="label">Total number of rooms</span>
                <input className="input" type="number" min={1} required value={form.totalRooms} onChange={(e) => set("totalRooms", e.target.value)} />
              </label>
              <label className="block">
                <span className="label">Total number of beds</span>
                <input className="input" type="number" min={1} required value={form.totalBeds} onChange={(e) => set("totalBeds", e.target.value)} />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {PG_SHARING.map((s) => (
                <label key={s} className="block">
                  <span className="label">{SHARING_LABELS[s]} (₹/bed/month)</span>
                  <input className="input" type="number" min={0} value={form.prices[s]} onChange={(e) => setPrice(s, e.target.value)} />
                </label>
              ))}
            </div>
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
          <PhotoUploader
            title={isPg ? "PG photos" : "Property photos"}
            hint="first photo is the cover"
            value={form.photos.building}
            onChange={(urls) => set("photos", { ...form.photos, building: urls })}
          />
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
