"use client";

import { useEffect, useState } from "react";

/** Call one of the site's JSON APIs; throws an Error with the server's message when it fails. */
export async function api(url, { method = "GET", body } = {}) {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}

export const rupees = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

export const formatDate = (d, withTime = false) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
      })
    : "—";

/** Public site settings (plan price, commission, contact numbers). Null while loading. */
export function useSiteSettings() {
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    let live = true;
    api("/api/settings")
      .then((d) => live && setSettings(d.settings))
      .catch(() => live && setSettings({}));
    return () => {
      live = false;
    };
  }, []);
  return settings;
}
