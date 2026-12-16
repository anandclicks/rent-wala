import { jsonError, jsonOk } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * Locality / landmark search for the listing form. Uses Google Places when GOOGLE_MAPS_API_KEY is
 * set (any sector, landmark, town, college...), otherwise OpenStreetMap so it still works without a key.
 * The key stays on the server.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().slice(0, 80);
  const city = (searchParams.get("city") || "").trim().slice(0, 40);
  if (q.length < 2) return jsonOk({ results: [] });

  if (!(await rateLimit(`places:${clientIp(request)}`, 90, 5 * 60 * 1000))) {
    return jsonError("Too many searches. Please wait a moment.", 429);
  }

  try {
    const key = process.env.GOOGLE_MAPS_API_KEY;
    return jsonOk({ results: key ? await google(q, city, key) : await osm(q, city), source: key ? "google" : "osm" });
  } catch (err) {
    console.error("Place search failed", err.message);
    return jsonOk({ results: [] });
  }
}

async function google(q, city, key) {
  const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({
      input: city ? `${q}, ${city}` : q,
      includedRegionCode: "in",
      languageCode: "en",
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`Google Places ${res.status}`);
  const data = await res.json();
  return (data.suggestions || [])
    .map((s) => s.placePrediction)
    .filter(Boolean)
    .slice(0, 8)
    .map((p) => ({
      name: p.structuredFormat?.mainText?.text || p.text?.text || "",
      detail: p.structuredFormat?.secondaryText?.text || "",
      pincode: "",
    }))
    .filter((r) => r.name);
}

async function osm(q, city) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", city ? `${q}, ${city}` : q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "8");
  url.searchParams.set("countrycodes", "in");
  const res = await fetch(url, {
    headers: { "User-Agent": "PropertyRentWala/1.0 (listing form locality search)", "Accept-Language": "en" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`OSM ${res.status}`);
  const rows = await res.json();
  const seen = new Set();
  return rows
    .map((r) => {
      const a = r.address || {};
      const name = r.name || a.neighbourhood || a.suburb || a.road || a.city_district || a.village || a.town || a.city || "";
      const detail = [a.suburb && a.suburb !== name ? a.suburb : "", a.city_district, a.city || a.town || a.village, a.state].filter(Boolean).join(", ");
      return { name, detail, pincode: /^\d{6}$/.test(a.postcode || "") ? a.postcode : "" };
    })
    .filter((r) => {
      const k = `${r.name}|${r.detail}`.toLowerCase();
      if (!r.name || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}
