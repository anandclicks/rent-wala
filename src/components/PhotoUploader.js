"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";

const MAX_SIDE = 1600;

/** Shrink a photo in the browser so uploads stay small (long side ≤ 1600px, JPEG). */
async function compress(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Only JPG, PNG or WebP photos");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not read this photo");
  return blob;
}

async function upload(file) {
  const body = new FormData();
  body.append("file", await compress(file), "photo.jpg");
  const res = await fetch("/api/uploads", { method: "POST", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url) throw new Error(data.error || "Upload failed");
  return data.url;
}

/** Pick, upload and order listing photos. The first photo is the cover. */
export default function PhotoUploader({
  value,
  onChange,
  title = "Photos",
  hint = "first photo is the cover",
  max = 10,
  showCover = true,
}) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");

  const addFiles = async (fileList) => {
    const files = [...fileList].slice(0, max - value.length);
    if (!files.length) return;
    setError("");
    setBusy(files.length);
    let urls = [...value];
    for (const file of files) {
      try {
        urls = [...urls, await upload(file)];
        onChange(urls);
      } catch (err) {
        setError(err.message);
      }
      setBusy((n) => n - 1);
    }
  };

  const remove = (url) => onChange(value.filter((u) => u !== url));
  const makeCover = (url) => onChange([url, ...value.filter((u) => u !== url)]);

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="text-xs text-muted">
          {value.length}/{max}
          {hint ? ` · ${hint}` : ""}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((url, i) => (
          <div key={url} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-line bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
            {!showCover ? null : i === 0 ? (
              <span className="absolute left-1.5 top-1.5 rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                Cover
              </span>
            ) : (
              <button
                type="button"
                onClick={() => makeCover(url)}
                className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white"
              >
                Set cover
              </button>
            )}
            <button
              type="button"
              onClick={() => remove(url)}
              aria-label={`Remove photo ${i + 1}`}
              className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {Array.from({ length: busy }).map((_, i) => (
          <div key={`busy-${i}`} className="grid aspect-[4/3] place-items-center rounded-lg border border-line bg-surface">
            <Loader2 className="h-5 w-5 animate-spin text-brand" />
          </div>
        ))}

        {value.length + busy < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="grid aspect-[4/3] place-items-center rounded-lg border border-dashed border-brand/40 bg-brand-soft text-brand transition hover:border-brand"
          >
            <span className="flex flex-col items-center gap-1 text-xs font-semibold">
              <ImagePlus className="h-5 w-5" />
              Add photos
            </span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      {error && <p className="mt-2 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
