"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BedDouble, Check, Loader2, Send } from "lucide-react";
import data from "@/data/data.json";
import {
  PROPERTY_CATEGORIES,
  SHARING_LABELS,
  getCategory,
  listingFieldsForKey,
} from "@/data/categories";
import LocalityPicker from "@/components/LocalityPicker";
import PhotoUploader from "@/components/PhotoUploader";
import ListingSubmitted from "@/components/ListingSubmitted";

const DEAL_LABELS = { rent: "Rent", sell: "Sell" };
const BHK_OPTIONS = ["1 RK", "1 BHK", "2 BHK", "3 BHK", "4 BHK", "4+ BHK"];
const FURNISHING = ["Unfurnished", "Semi-Furnished", "Fully Furnished"];
const PG_FOR = ["Boys", "Girls", "Co-living (Unisex)"];

export const PG_AMENITIES = [
  "Wi-Fi",
  "AC",
  "Meals Included",
  "Laundry",
  "Housekeeping",
  "Power Backup",
  "CCTV",
  "Security Guard",
  "RO Drinking Water",
  "Geyser",
  "Refrigerator",
  "TV",
  "Attached Washroom",
  "Wardrobe",
  "Study Table",
  "Parking",
  "Lift",
  "Gym",
  "Biometric Entry",
  "Common Lounge",
];

export const AMENITIES = [
  "Lift",
  "Power Backup",
  "Parking",
  "Security",
  "Gym",
  "Swimming Pool",
  "Club House",
  "Gas Pipeline",
  "Air Conditioning",
  "Internet/WiFi",
];

/** The three sharing types an owner prices; each is optional but at least one is needed. */
export const PG_SHARING = ["single", "double", "triple"];
const EMPTY_PRICES = Object.fromEntries(PG_SHARING.map((k) => [k, ""]));

const INITIAL = {
  categoryKey: "",
  listingType: "",
  title: "",
  city: "",
  locality: "",
  address: "",
  pincode: "",
  pgFor: "",
  totalRooms: "",
  totalBeds: "",
  prices: EMPTY_PRICES,
  deposit: "",
  bhk: "",
  bathrooms: "",
  carpetArea: "",
  floor: "",
  totalFloors: "",
  furnishing: "",
  propertyAge: "",
  facing: "",
  price: "",
  maintenance: "",
  amenities: [],
  description: "",
  photos: { building: [], rooms: [], common: [] },
  mobile: "",
};

const STEP_TITLES = {
  1: "What are you listing?",
  2: "Where is your property?",
  3: "Property details",
  4: "Amenities & photos",
  5: "Review & submit",
};
const TOTAL_STEPS = 5;

const positive = (v) => Number(v) > 0;

export default function ListPropertyForm({ user, onSubmitted }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL);
  const [submitted, setSubmitted] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const category = getCategory(form.categoryKey);
  const fields = listingFieldsForKey(form.categoryKey);
  const isPg = form.categoryKey === "pg";
  const isLand = form.categoryKey === "lands";
  const isCommercial = fields?.category === "COMMERCIAL";
  const needsMobile = !user?.mobile;
  const pickedPrices = PG_SHARING.filter((k) => positive(form.prices[k]));
  const minPrice = pickedPrices.length ? Math.min(...pickedPrices.map((k) => Number(form.prices[k]))) : 0;

  const localitiesForCity = useMemo(
    () => data.localities.filter((l) => l.city === form.city),
    [form.city]
  );

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const updatePrice = (key, value) =>
    setForm((prev) => ({ ...prev, prices: { ...prev.prices, [key]: value } }));

  const toggleAmenity = (item) =>
    setForm((prev) => ({
      ...prev,
      amenities: prev.amenities.includes(item)
        ? prev.amenities.filter((a) => a !== item)
        : [...prev.amenities, item],
    }));

  const setPhotos = (key, urls) =>
    setForm((prev) => ({ ...prev, photos: { ...prev.photos, [key]: urls } }));

  const chooseCategory = (key) => {
    const deals = listingFieldsForKey(key).deals;
    update({ categoryKey: key, listingType: deals.length === 1 ? deals[0] : "", amenities: [] });
  };

  const canContinue = () => {
    switch (step) {
      case 1:
        return Boolean(form.categoryKey && form.listingType);
      case 2:
        return (
          form.title.trim().length >= 3 &&
          form.city &&
          form.locality.trim() &&
          form.address.trim().length >= 5 &&
          /^\d{6}$/.test(form.pincode)
        );
      case 3:
        if (isPg) {
          return form.pgFor && positive(form.totalRooms) && positive(form.totalBeds) && pickedPrices.length > 0;
        }
        return (
          positive(form.price) &&
          (isLand || positive(form.carpetArea)) &&
          (isLand || isCommercial || form.bhk) &&
          (isLand || form.furnishing)
        );
      case 4:
        return form.photos.building.length > 0;
      case 5:
        return !submitting && (!needsMobile || /^[6-9]\d{9}$/.test(form.mobile));
      default:
        return false;
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          roomTypes: isPg ? pickedPrices.map((sharing) => ({ sharing, price: form.prices[sharing] })) : [],
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.listing) {
        throw new Error(result.error || "Could not submit. Please try again.");
      }
      setSubmitted(result.listing);
      onSubmitted?.(result.listing);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!canContinue()) return;
    if (step === TOTAL_STEPS) {
      submit();
      return;
    }
    setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(s - 1, 1));

  const reset = () => {
    setForm(INITIAL);
    setStep(1);
    setSubmitted(null);
    setSubmitError("");
  };

  if (submitted) {
    return <ListingSubmitted listing={submitted} onPostAnother={reset} onChange={onSubmitted} />;
  }

  return (
    <div className="card shadow-card">
      <div className="border-b border-line px-5 py-5 sm:px-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand">
              Step {step} of {TOTAL_STEPS}
            </p>
            <h2 className="mt-1 text-xl font-bold text-ink">{STEP_TITLES[step]}</h2>
          </div>
          <span className="badge badge-success hidden normal-case tracking-normal sm:inline-flex">
            Free listing
          </span>
        </div>
        <div className="mt-4 flex gap-1.5">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${
                i < step ? "bg-brand" : "bg-line"
              }`}
            />
          ))}
        </div>
      </div>

      <div key={step} className="animate-fade-up px-5 py-6 sm:px-8 sm:py-8">
        {step === 1 && (
          <div className="space-y-8">
            <div>
              <p className="mb-3 text-sm font-semibold text-ink">Property type</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {PROPERTY_CATEGORIES.map((cat) => {
                  const active = form.categoryKey === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => chooseCategory(cat.key)}
                      aria-pressed={active}
                      className={`flex items-center gap-3 rounded-xl border p-3 text-left transition duration-200 active:scale-[0.98] ${
                        active
                          ? "border-brand bg-brand-soft ring-4 ring-brand/10"
                          : "border-line hover:border-brand/40 hover:shadow-card"
                      }`}
                    >
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition ${
                          active ? "bg-brand text-white" : "bg-brand-light text-brand"
                        }`}
                      >
                        <cat.icon className="h-5 w-5" />
                      </span>
                      <span className="text-sm font-bold leading-tight text-ink">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {fields && fields.deals.length > 1 && (
              <div>
                <p className="mb-3 text-sm font-semibold text-ink">I want to</p>
                <div className="flex flex-wrap gap-2">
                  {fields.deals.map((deal) => (
                    <button
                      key={deal}
                      type="button"
                      onClick={() => update({ listingType: deal })}
                      aria-pressed={form.listingType === deal}
                      className={`chip h-10 px-5 text-sm ${form.listingType === deal ? "chip-active" : ""}`}
                    >
                      {isLand && deal === "rent" ? "Lease" : DEAL_LABELS[deal]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={isPg ? "PG name" : "Property name"} className="sm:col-span-2">
              <input
                type="text"
                maxLength={120}
                value={form.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder={isPg ? "e.g. Sunrise Boys PG" : "e.g. Green Valley Apartments"}
                className={inputClass}
              />
            </Field>
            <Field label="City">
              <select
                value={form.city}
                onChange={(e) => update({ city: e.target.value, locality: "" })}
                className={inputClass}
              >
                <option value="">Select city</option>
                {data.cities.map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
            </Field>
            <Field label="Locality / Sector / Landmark">
              <LocalityPicker
                city={form.city}
                value={form.locality}
                localities={localitiesForCity}
                inputClass={inputClass}
                onChange={(locality, extra) =>
                  update({ locality, ...(extra?.pincode && !form.pincode ? { pincode: extra.pincode } : {}) })
                }
              />
            </Field>
            <Field label="Full address" className="sm:col-span-2">
              <textarea
                rows={3}
                value={form.address}
                onChange={(e) => update({ address: e.target.value })}
                placeholder="House / plot no., building, street, landmark"
                className={inputClass}
              />
            </Field>
            <Field label="Pincode">
              <input
                type="text"
                inputMode="numeric"
                value={form.pincode}
                onChange={(e) => update({ pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                placeholder="6-digit pincode"
                className={inputClass}
              />
            </Field>
          </div>
        )}

        {step === 3 && isPg && (
          <div className="space-y-6">
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="PG for">
                <select
                  value={form.pgFor}
                  onChange={(e) => update({ pgFor: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Select</option>
                  {PG_FOR.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Total number of rooms">
                <input
                  type="number"
                  min="1"
                  value={form.totalRooms}
                  onChange={(e) => update({ totalRooms: e.target.value })}
                  placeholder="e.g. 12"
                  className={inputClass}
                />
              </Field>
              <Field label="Total number of beds">
                <input
                  type="number"
                  min="1"
                  value={form.totalBeds}
                  onChange={(e) => update({ totalBeds: e.target.value })}
                  placeholder="e.g. 30"
                  className={inputClass}
                />
              </Field>
            </div>

            <div>
              <p className="label">Rent per bed (₹ / month) — fill the sharing types you have</p>
              <div className="mt-2 grid gap-4 sm:grid-cols-3">
                {PG_SHARING.map((key) => (
                  <Field key={key} label={SHARING_LABELS[key]}>
                    <input
                      type="number"
                      min="0"
                      value={form.prices[key]}
                      onChange={(e) => updatePrice(key, e.target.value)}
                      placeholder="e.g. 8000"
                      className={inputClass}
                    />
                  </Field>
                ))}
              </div>
              {pickedPrices.length === 0 && (
                <p className="mt-2 text-xs text-muted">Enter the rent for at least one sharing type.</p>
              )}
            </div>

            <Field label="Security deposit (₹, optional)">
              <input
                type="number"
                min="0"
                value={form.deposit}
                onChange={(e) => update({ deposit: e.target.value })}
                placeholder="e.g. 10000"
                className={inputClass}
              />
            </Field>
          </div>
        )}

        {step === 3 && !isPg && (
          <div className="grid gap-5 sm:grid-cols-2">
            {!isLand && !isCommercial && (
              <Field label="BHK / Configuration">
                <select value={form.bhk} onChange={(e) => update({ bhk: e.target.value })} className={inputClass}>
                  <option value="">Select BHK</option>
                  {BHK_OPTIONS.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </Field>
            )}
            {!isLand && (
              <Field label="Bathrooms">
                <select
                  value={form.bathrooms}
                  onChange={(e) => update({ bathrooms: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Select</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={isLand ? "Plot area (sq.ft, optional)" : "Carpet area (sq.ft)"}>
              <input
                type="number"
                min="0"
                value={form.carpetArea}
                onChange={(e) => update({ carpetArea: e.target.value })}
                placeholder="e.g. 1200"
                className={inputClass}
              />
            </Field>
            {!isLand && (
              <>
                <Field label="Floor no.">
                  <input
                    type="text"
                    value={form.floor}
                    onChange={(e) => update({ floor: e.target.value })}
                    placeholder="e.g. 3"
                    className={inputClass}
                  />
                </Field>
                <Field label="Total floors">
                  <input
                    type="text"
                    value={form.totalFloors}
                    onChange={(e) => update({ totalFloors: e.target.value })}
                    placeholder="e.g. 12"
                    className={inputClass}
                  />
                </Field>
                <Field label="Furnishing">
                  <select
                    value={form.furnishing}
                    onChange={(e) => update({ furnishing: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">Select furnishing</option>
                    {FURNISHING.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Property age">
                  <select
                    value={form.propertyAge}
                    onChange={(e) => update({ propertyAge: e.target.value })}
                    className={inputClass}
                  >
                    <option value="">Select age (optional)</option>
                    {["Under Construction", "0-1 years", "1-5 years", "5-10 years", "10+ years"].map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Facing">
                  <select value={form.facing} onChange={(e) => update({ facing: e.target.value })} className={inputClass}>
                    <option value="">Select facing (optional)</option>
                    {["North", "South", "East", "West", "North-East", "North-West", "South-East", "South-West"].map(
                      (f) => (
                        <option key={f}>{f}</option>
                      )
                    )}
                  </select>
                </Field>
              </>
            )}
            <Field
              label={form.listingType === "sell" ? "Expected price (₹)" : "Monthly rent (₹)"}
              className="sm:col-span-2"
            >
              <input
                type="number"
                min="0"
                value={form.price}
                onChange={(e) => update({ price: e.target.value })}
                placeholder={form.listingType === "sell" ? "e.g. 8500000" : "e.g. 25000"}
                className={inputClass}
              />
            </Field>
            {form.listingType === "rent" && !isLand && (
              <>
                <Field label="Security deposit (₹)">
                  <input
                    type="number"
                    min="0"
                    value={form.deposit}
                    onChange={(e) => update({ deposit: e.target.value })}
                    placeholder="Optional"
                    className={inputClass}
                  />
                </Field>
                <Field label="Maintenance (₹/month)">
                  <input
                    type="number"
                    min="0"
                    value={form.maintenance}
                    onChange={(e) => update({ maintenance: e.target.value })}
                    placeholder="Optional"
                    className={inputClass}
                  />
                </Field>
              </>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-7">
            <div>
              <p className="mb-3 text-sm font-semibold text-ink">
                {isPg ? "What does the PG offer?" : "Amenities"}
              </p>
              <div className="flex flex-wrap gap-2">
                {(isPg ? PG_AMENITIES : AMENITIES).map((item) => {
                  const on = form.amenities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAmenity(item)}
                      aria-pressed={on}
                      className={`chip ${on ? "chip-active" : ""}`}
                    >
                      {on && <Check className="h-3.5 w-3.5" />}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <Field label="Description (optional)">
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => update({ description: e.target.value })}
                placeholder="Food timings, house rules, nearby metro / colleges / offices..."
                className={inputClass}
              />
            </Field>

            <div className="space-y-6 rounded-xl border border-line p-4 sm:p-5">
              <p className="text-sm text-muted">
                Upload <span className="font-semibold text-ink">real photos</span> of the property — listings
                with genuine photos get far more enquiries.
              </p>
              <PhotoUploader
                title={isPg ? "PG photos" : "Property photos"}
                hint="at least 1 · first photo is the cover"
                value={form.photos.building}
                onChange={(urls) => setPhotos("building", urls)}
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <Summary
              rows={[
                ["Type", category?.label],
                ["Deal", isLand && form.listingType === "rent" ? "Lease" : DEAL_LABELS[form.listingType]],
                ["Name", form.title],
                ["Address", [form.address, form.locality, form.city, form.pincode].filter(Boolean).join(", ")],
                ...(isPg
                  ? [
                      ["PG for", form.pgFor],
                      ["Rooms / beds", `${form.totalRooms} rooms · ${form.totalBeds} beds`],
                      [
                        "Rent per bed",
                        pickedPrices
                          .map((k) => `${SHARING_LABELS[k]}: ₹${Number(form.prices[k]).toLocaleString("en-IN")}`)
                          .join(" · "),
                      ],
                    ]
                  : [["Price", form.price ? `₹ ${Number(form.price).toLocaleString("en-IN")}` : ""]]),
                ["Amenities", form.amenities.join(", ")],
                ["Photos", `${form.photos.building.length}`],
              ]}
            />

            <div className="rounded-xl border border-line bg-surface p-4 text-sm">
              <p className="font-semibold text-ink">Contact for this listing</p>
              <p className="mt-1 text-muted">
                {user?.name} · {user?.email}
                {user?.mobile ? ` · +91 ${user.mobile}` : ""}
              </p>
              {needsMobile && (
                <Field label="Mobile number" className="mt-3">
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={form.mobile}
                    onChange={(e) => update({ mobile: e.target.value.replace(/\D/g, "").slice(-10) })}
                    placeholder="10-digit mobile number"
                    className={inputClass}
                  />
                </Field>
              )}
            </div>

            {submitError && (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm font-medium text-danger">{submitError}</p>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-4 sm:px-8">
        <button type="button" onClick={back} disabled={step === 1} className="btn btn-outline">
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <button type="button" onClick={next} disabled={!canContinue()} className="btn btn-primary">
          {step === TOTAL_STEPS ? (submitting ? "Submitting..." : "Submit listing") : "Continue"}
          {step !== TOTAL_STEPS ? (
            <ArrowRight className="h-4 w-4" />
          ) : submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

const inputClass = "input";

function Field({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Stat({ label, value }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
      <BedDouble className="h-4 w-4 text-brand" />
      <span className="text-xs text-muted">{label}</span>
      <span className="text-sm font-bold text-ink">{value}</span>
    </div>
  );
}

function Summary({ rows }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-sm font-bold text-ink">Listing summary</p>
      <dl className="mt-3 space-y-2">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 text-sm">
              <dt className="shrink-0 text-muted">{k}</dt>
              <dd className="text-right font-medium text-ink">{v}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}
