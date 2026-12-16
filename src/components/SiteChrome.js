"use client";

import { usePathname } from "next/navigation";

/** Wraps the public site's header, footer and floating buttons; the admin panel shows none of them. */
export default function SiteChrome({ children }) {
  const pathname = usePathname() || "";
  // The admin panel and the owner dashboard are apps of their own: no public header or footer there.
  const inApp =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/owner" ||
    pathname.startsWith("/owner/listings");
  if (inApp) return null;
  return children;
}
