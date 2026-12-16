"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";

/**
 * Locality / sector / landmark search box. Type a sector, area, town, college or landmark and pick a
 * suggestion (from Google Places when configured on the server). Known localities of the chosen city
 * show first; whatever is typed is kept too, so nothing blocks the owner.
 */
export default function LocalityPicker({ city, value, onChange, localities = [], inputClass = "input" }) {
  const [text, setText] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [remote, setRemote] = useState([]);
  const [loading, setLoading] = useState(false);
  const box = useRef(null);
  const reqId = useRef(0);

  // Reset the box when the form clears the locality (e.g. the city changed).
  useEffect(() => {
    if (!value) setText("");
  }, [value]);

  useEffect(() => {
    const onDoc = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2 || !city) {
      setRemote([]);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}&city=${encodeURIComponent(city)}`);
        const data = await res.json();
        if (id === reqId.current) setRemote(data.results || []);
      } catch {
        if (id === reqId.current) setRemote([]);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [text, open, city]);

  const q = text.trim().toLowerCase();
  const known = (q ? localities.filter((l) => l.name.toLowerCase().includes(q)) : localities).slice(0, q ? 4 : 8);
  const knownNames = new Set(known.map((l) => l.name.toLowerCase()));
  const extra = remote.filter((r) => !knownNames.has(r.name.toLowerCase()));

  const pick = (name, pincode = "") => {
    setText(name);
    setOpen(false);
    onChange(name, { pincode });
  };

  return (
    <div ref={box} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="text"
          value={text}
          disabled={!city}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            onChange(e.target.value, {});
          }}
          placeholder={city ? "Search sector, area, landmark, college..." : "Select a city first"}
          className={`${inputClass} pl-9`}
          autoComplete="off"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-brand" />}
      </div>

      {open && city && (known.length > 0 || extra.length > 0 || (q.length >= 2 && !loading)) && (
        <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line bg-white py-1 shadow-lg">
          {known.map((l) => (
            <li key={`k-${l.name}`}>
              <button type="button" onClick={() => pick(l.name)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface">
                <MapPin className="h-4 w-4 shrink-0 text-brand" />
                <span className="text-ink">{l.name}</span>
              </button>
            </li>
          ))}
          {extra.map((r, i) => (
            <li key={`r-${i}-${r.name}`}>
              <button type="button" onClick={() => pick(r.name, r.pincode)} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-surface">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
                <span className="min-w-0">
                  <span className="block text-ink">{r.name}</span>
                  {r.detail && <span className="block truncate text-xs text-muted">{r.detail}</span>}
                </span>
              </button>
            </li>
          ))}
          {q.length >= 2 && !loading && extra.length === 0 && known.length === 0 && (
            <li className="px-3 py-2 text-xs text-muted">No suggestions. We will use &quot;{text.trim()}&quot; as typed.</li>
          )}
          {q.length >= 2 && (
            <li className="border-t border-line px-3 py-1.5 text-[11px] text-muted">Not listed? Keep typing, your text is used as the locality.</li>
          )}
        </ul>
      )}
    </div>
  );
}
