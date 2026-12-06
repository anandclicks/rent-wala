"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  ArrowLeft,
  BadgeIndianRupee,
  CalendarCheck,
  FileUp,
  History,
  Inbox,
  LayoutDashboard,
  LayoutList,
  Loader2,
  LockKeyhole,
  Plus,
  ReceiptIndianRupee,
  Settings,
  ShieldCheck,
  UserRoundCog,
  UsersRound,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can, isStaff, ROLE_LABELS } from "@/lib/roles";

// `perm` decides who sees each page (see lib/roles). "admin" = admins only.
const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard", exact: true },
  { href: "/admin/properties", label: "Listings", icon: LayoutList, perm: "listings:view", exact: true },
  { href: "/admin/properties/new", label: "Add Listing", icon: Plus, perm: "admin" },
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

const allowed = (role, perm) => (perm === "admin" ? role === "ADMIN" : can(role, perm));

export default function AdminShell({ children }) {
  const { user, ready, openAuth } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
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
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand">Admin Panel</p>
            <p className="flex items-center gap-1 text-sm text-muted">
              <ShieldCheck className="h-3.5 w-3.5" /> {user.name || user.email} · {ROLE_LABELS[user.role]}
            </p>
          </div>
          <Link href="/" className="link text-sm">
            <ArrowLeft className="h-4 w-4" />
            Back to site
          </Link>
        </div>
      </div>

      <div className="container-page grid gap-6 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
        <nav className="no-scrollbar flex gap-2 overflow-x-auto lg:flex-col lg:gap-1 lg:overflow-visible">
          {NAV.filter((item) => allowed(user.role, item.perm)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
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
          {NAV.some((n) => pathname === n.href && !allowed(user.role, n.perm)) ? (
            <p className="card p-6 text-sm text-muted">Your role ({ROLE_LABELS[user.role]}) cannot open this page.</p>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}
