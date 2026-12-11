"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, PlusCircle, Search, UserRound } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", icon: Home, match: (p) => p === "/" },
  { href: "/search", label: "Search", icon: Search, match: (p) => p.startsWith("/search") },
  { href: "/list-your-property", label: "Post", icon: PlusCircle, match: (p) => p.startsWith("/list-your-property"), primary: true },
  { href: "/owner", label: "Owner", icon: UserRound, match: (p) => p.startsWith("/owner") },
];

/** App-style bottom bar for phones. Hidden on admin and property pages (which have their own bars). */
export default function MobileBottomNav() {
  const pathname = usePathname() || "/";
  if (pathname.startsWith("/admin") || pathname.startsWith("/property/")) return null;

  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {ITEMS.map(({ href, label, icon: Icon, match, primary }) => {
          const active = match(pathname);
          return (
            <li key={label}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${
                  active || primary ? "text-brand" : "text-muted"
                }`}
              >
                <Icon className={`h-[22px] w-[22px] ${primary ? "h-6 w-6" : ""}`} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
