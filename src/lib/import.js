import { SHARING_LABELS, listingFieldsForKey } from "@/data/categories";

/** Columns of the bulk-import CSV, in template order. */
export const IMPORT_COLUMNS = [
  "title",
  "type",
  "deal",
  "city",
  "locality",
  "address",
  "pincode",
  "price",
  "pg_for",
  "single_price",
  "double_price",
  "triple_price",
  "four_price",
  "five_price",
  "total_rooms",
  "total_beds",
  "furnishing",
  "amenities",
  "images",
  "description",
  "owner_name",
  "owner_mobile",
  "owner_email",
];

export const MAX_IMPORT_ROWS = 2000;
export const IMPORT_CHUNK = 25;

const TYPE_ALIASES = {
  pg: "pg",
  hostel: "pg",
  "pg / hostel": "pg",
  "pg/hostel": "pg",
  coliving: "pg",
  "co-living": "pg",
  room: "rooms",
  rooms: "rooms",
  flat: "flats",
  flats: "flats",
  apartment: "flats",
  villa: "villas",
  villas: "villas",
  house: "independent",
  kothi: "independent",
  "independent house": "independent",
  independent: "independent",
  land: "lands",
  plot: "lands",
  lands: "lands",
  coworking: "coworking",
  "co-working": "coworking",
  commercial: "commercial",
  office: "office",
  shop: "office",
};

const PG_FOR = { boys: "Boys", male: "Boys", girls: "Girls", female: "Girls", unisex: "Unisex", "co-living": "Unisex", coliving: "Unisex", both: "Unisex" };
const FURNISHING = { "fully furnished": "Fully Furnished", furnished: "Fully Furnished", "semi-furnished": "Semi-Furnished", semi: "Semi-Furnished", unfurnished: "Unfurnished" };

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const num = (v) => {
  const n = Number(String(v ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};
const list = (v) =>
  String(v ?? "")
    .split(/[;|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

/** Same title + locality + city (any case / spacing) counts as the same property. */
export function duplicateKey(title, locality, city) {
  return [title, locality, city].map((s) => clean(s).toLowerCase()).join("|");
}

/**
 * Check one CSV row and turn it into listing fields. Returns { errors, key, data }; `data` is
 * only set when there are no errors.
 */
export function validateImportRow(raw) {
  const r = Object.fromEntries(Object.entries(raw || {}).map(([k, v]) => [k.trim().toLowerCase(), v]));
  const errors = [];

  const title = clean(r.title);
  const city = clean(r.city);
  const locality = clean(r.locality);
  if (title.length < 3) errors.push("title is missing");
  if (city.length < 2) errors.push("city is missing");
  if (locality.length < 2) errors.push("locality is missing");

  const typeKey = TYPE_ALIASES[clean(r.type || "pg").toLowerCase()];
  const fields = typeKey ? listingFieldsForKey(typeKey) : null;
  if (!fields) errors.push(`type "${clean(r.type)}" is not one of: pg, flat, room, villa, house, land, office, coworking, commercial`);

  const dealRaw = clean(r.deal || "rent").toLowerCase();
  const deal = ["sell", "sale", "buy"].includes(dealRaw) ? "sell" : dealRaw === "rent" ? "rent" : null;
  if (!deal) errors.push(`deal "${clean(r.deal)}" must be rent or sell`);
  else if (fields && !fields.deals.includes(deal)) errors.push(`${typeKey} cannot be listed for ${deal}`);

  const pincode = clean(r.pincode);
  if (pincode && !/^\d{6}$/.test(pincode)) errors.push("pincode must be 6 digits");

  const mobile = clean(r.owner_mobile).replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(mobile)) errors.push("owner_mobile must be a 10-digit Indian mobile number");
  const ownerName = clean(r.owner_name) || null;
  const ownerEmail = clean(r.owner_email).toLowerCase();
  if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) errors.push("owner_email is not a valid email");

  const isPg = fields?.category === "PG";
  const roomOptions = isPg
    ? Object.keys(SHARING_LABELS)
        .map((s) => ({ sharing: s, price: num(r[`${s}_price`]) }))
        .filter((o) => o.price)
        .map((o) => ({ name: SHARING_LABELS[o.sharing], sharing: o.sharing, rooms: null, beds: null, price: o.price, furniture: [] }))
    : [];
  const price = isPg && roomOptions.length ? Math.min(...roomOptions.map((o) => o.price)) : num(r.price);
  if (!price) errors.push(isPg ? "add price or at least one of single_price … five_price" : "price is missing");

  const images = list(r.images).filter((u) => /^https?:\/\/\S+$/i.test(u)).slice(0, 10);
  const totalBeds = num(r.total_beds);
  const totalRooms = num(r.total_rooms);
  const pgFor = isPg ? PG_FOR[clean(r.pg_for).toLowerCase()] || null : null;
  if (isPg && clean(r.pg_for) && !pgFor) errors.push("pg_for must be Boys, Girls or Unisex");

  const key = duplicateKey(title, locality, city);
  if (errors.length || !fields) return { errors, key };

  const highlights = [];
  if (totalRooms && totalBeds) highlights.push(`${totalRooms} rooms · ${totalBeds} beds`);
  else if (totalBeds) highlights.push(`${totalBeds} beds`);

  return {
    errors,
    key,
    data: {
      property: {
        title,
        description: clean(r.description) || null,
        category: fields.category,
        propertyType: fields.propertyType,
        listingType: deal === "sell" ? "SELL" : "RENT",
        city,
        locality,
        address: clean(r.address) || null,
        pincode: pincode || null,
        price,
        furnishing: FURNISHING[clean(r.furnishing).toLowerCase()] || null,
        suitableFor: pgFor,
        roomOptions: roomOptions.length ? roomOptions : undefined,
        sharing: roomOptions.map((o) => o.sharing),
        totalRooms,
        totalBeds,
        amenities: list(r.amenities).slice(0, 40),
        highlights,
        // No photo: the site shows its placeholder image.
        images,
        source: "import",
      },
      owner: { name: ownerName, mobile, email: ownerEmail || null },
    },
  };
}

