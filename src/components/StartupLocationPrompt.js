"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import NearbyPrompt from "@/components/NearbyPrompt";
import { getNearbyPromptAnswer, readSavedCoords, requestCoords } from "@/lib/geo";

// The search page asks on its own (with the picked category); admin never needs it.
const SKIP_PREFIXES = ["/search", "/admin"];

// Moving between pages inside the site never asks again.
let answeredThisLoad = false;

/**
 * Asks for the visitor's location once. If they allow, close the popup, or say "Not now", the
 * answer is remembered on this device and the popup does not come back. If they had allowed it,
 * the location is quietly refreshed on later visits (the browser keeps that permission, so there is no popup).
 */
export default function StartupLocationPrompt() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const skip = SKIP_PREFIXES.some((p) => pathname.startsWith(p));

  useEffect(() => {
    if (skip || answeredThisLoad) return;
    const answer = getNearbyPromptAnswer();
    if (answer) {
      answeredThisLoad = true;
      if (answer === "allowed" && !readSavedCoords()) requestCoords().catch(() => {});
      return;
    }
    // Deferred so the state update doesn't run synchronously inside the effect.
    const t = setTimeout(() => setOpen(true), 0);
    return () => clearTimeout(t);
  }, [skip]);

  const close = () => {
    answeredThisLoad = true;
    setOpen(false);
  };

  if (!open || skip) return null;
  return <NearbyPrompt onCoords={() => {}} onClose={close} />;
}
