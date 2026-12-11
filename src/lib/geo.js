/**
 * Visitor location for "nearest first" search results.
 * Coordinates never leave the browser: they're kept in sessionStorage and only used to sort.
 */

const COORDS_KEY = "prw-coords";
const PROMPT_KEY = "prw-nearby-prompt";

/** Great-circle distance in km between two { lat, lng } points. */
export function distanceKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function formatDistance(km) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

export function readSavedCoords() {
  if (typeof window === "undefined") return null;
  try {
    const c = JSON.parse(sessionStorage.getItem(COORDS_KEY) || "null");
    return Number.isFinite(c?.lat) && Number.isFinite(c?.lng) ? c : null;
  } catch {
    return null;
  }
}

function saveCoords(coords) {
  try {
    sessionStorage.setItem(COORDS_KEY, JSON.stringify(coords));
  } catch {
    // Storage blocked (private mode etc.) — sorting still works for this page view.
  }
}

/** The visitor's saved answer to the location prompt: "allowed" | "blocked" | "dismissed" | null. */
export function getNearbyPromptAnswer() {
  if (typeof window === "undefined") return "dismissed";
  try {
    return localStorage.getItem(PROMPT_KEY) || sessionStorage.getItem(PROMPT_KEY) || null;
  } catch {
    return null;
  }
}

/**
 * True once the visitor has answered the location prompt in any way (Allow, blocked, "Not now" or
 * closed it). The answer is remembered on this device, so the prompt is not shown again and again.
 */
export function wasNearbyPromptAnswered() {
  return getNearbyPromptAnswer() !== null;
}

export function markNearbyPromptAnswered(answer) {
  try {
    localStorage.setItem(PROMPT_KEY, answer);
  } catch {
    try {
      sessionStorage.setItem(PROMPT_KEY, answer);
    } catch {
      // Ignore — storage is blocked entirely.
    }
  }
}

/** Ask the browser for the visitor's position. Resolves { lat, lng } or rejects with a friendly message. */
export function requestCoords() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Your browser doesn't support location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        saveCoords(coords);
        resolve(coords);
      },
      (err) => {
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location is blocked. You can still search any area from the search bar."
              : "Couldn't get your location. You can still search any area from the search bar."
          )
        );
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 }
    );
  });
}
