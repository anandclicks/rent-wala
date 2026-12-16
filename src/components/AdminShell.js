"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BadgeIndianRupee,
  BedDouble,
  ExternalLink,
  ClipboardCheck,
  Crown,
  Wallet,
  CalendarCheck,
  FileUp,
  History,
  Inbox,
  LayoutDashboard,
  LayoutList,
  Loader2,
  Menu,
  X,
  LockKeyhole,
  Plus,
  ReceiptIndianRupee,
  Settings,
  ShieldCheck,
  UserRoundCog,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can, isStaff, isSuperAdmin, ROLE_LABELS } from "@/lib/roles";

// `perm` decides who sees each page (see lib/roles). "admin" = admins only.
const NAV = [
  { href: "/admin/main", label: "Main Admin", icon: Crown, perm: "main" },
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard", exact: true },
  { href: "/admin/properties", label: "Listings", icon: LayoutList, perm: "listings:view", exact: true },
  { href: "/admin/properties/new", label: "Add Listing", icon: Plus, perm: "listings:add" },
  { href: "/admin/approvals", label: "Approvals", icon: ClipboardCheck, perm: "approvals" },
  { href: "/admin/inventory", label: "Rooms & Beds", icon: BedDouble, perm: "inventory:edit" },
  { href: "/admin/earnings", label: "Owner Earnings", icon: Wallet, perm: "earnings:view" },
  { href: "/admin/inquiries", label: "Customer Leads", icon: Inbox, perm: "leads:view" },
  { href: "/admin/visits", label: "Visits", icon: CalendarCheck, perm: "leads:view" },
  { href: "/admin/bookings", label: "Bookings", icon: ReceiptIndianRupee, perm: "leads:all" },
  { href: "/admin/owners", label: "Owners", icon: UsersRound, perm: "owners:view" },
  { href: "/admin/leads", label: "Paid Plans", icon: BadgeIndianRupee, perm: "owners:view" },
  { href: "/admin/import", label: "Bulk Import", icon: FileUp, perm: "admin" },
  { href: "/admin/staff", label: "Team", icon: UserRoundCog, perm: "admin" },
  { href: "/admin/activity", label: "Activity Log", icon: History, perm: "activity:view" },
  { href: "/admin/settings", label: "Settings", icon: Settings, perm: "admin" },
];

// "admin" = Super Admin only. "approvals" = Super Admin sees the queue to decide, other staff see
// the requests they sent.
const allowed = ({ role, isMainAdmin }, perm) =>
  perm === "main" ? !!isMainAdmin : perm === "admin" ? isSuperAdmin(role) : perm === "approvals" ? can(role, "approvals:decide") || can(role, "listings:review_request") || can(role, "listings:delete_request") : can(role, perm);

export default function AdminShell({ children }) {
  const { user, ready, openAuth, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  // Phones: the menu sits behind a hamburger button.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!ready) return;
    if (!user) openAuth("signin");
    else if (!isStaff(user.role)) router.replace("/");
  }, [user, ready, openAuth, router]);

  if (!ready || (user && !isStaff(user.role))) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-muted">
        <Loader2 className="h-5 w-5 animate-spin text-brand" />
        Loading admin...
      </div>
    );
  }

  if (!user || !isStaff(user.role)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-brand-light text-brand">
          <LockKeyhole className="h-6 w-6" />
        </span>
        <p className="text-lg font-bold text-ink">Admin access required</p>
        <p className="mt-2 text-sm text-muted">
          Sign in with your team email ({process.env.NEXT_PUBLIC_ADMIN_EMAIL || "admin@propertyrentwala.com"} for the admin).
        </p>
        <button
          type="button"
          onClick={() => openAuth("signin")}
          className="btn btn-primary mt-4"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <div className="border-b border-line bg-white">
        <div className="container-page flex items-center justify-between py-4">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="icon-btn -ml-2 mr-1 shrink-0 text-ink/80 lg:hidden"
          >
            {menuOpen ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-brand">Admin Panel</p>
            <p className="flex min-w-0 items-center gap-1 text-xs text-muted sm:text-sm">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{user.isMainAdmin ? `${user.email} · Main Admin` : `${user.name || user.email} · ${ROLE_LABELS[user.role]}`}</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 whitespace-nowrap sm:gap-4">
            <Link href="/" target="_blank" rel="noopener" className="link text-sm">
              <ExternalLink className="h-4 w-4" />
              Open website
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/");
              }}
              className="text-sm font-semibold text-danger"
            >
              Log out
            </button>
          </div>
        </div>
      </div>

      <div className="container-page grid gap-6 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
        <nav className={`${menuOpen ? "grid" : "hidden"} grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:flex lg:flex-col lg:gap-1`}>
          {NAV.filter((item) => allowed(user, item.perm)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMenuOpen(false)}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-3 text-center text-xs font-medium leading-tight transition lg:flex-row lg:justify-start lg:gap-2.5 lg:px-4 lg:py-2.5 lg:text-left lg:text-sm ${
                pathname === item.href || (!item.exact && pathname.startsWith(item.href + "/"))
                  ? "bg-brand text-white shadow-sm shadow-brand/20"
                  : "bg-white text-ink/80 ring-1 ring-line hover:text-brand lg:bg-transparent lg:ring-0 lg:hover:bg-white"
              }`}
            >
              <item.icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          {NAV.some((n) => pathname === n.href && !allowed(user, n.perm)) ? (
            <p className="card p-6 text-sm text-muted">Your role ({user.isMainAdmin ? "Main Admin" : ROLE_LABELS[user.role]}) cannot open this page.</p>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}
