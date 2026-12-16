import Link from "next/link";
import { ArrowRight, BadgeIndianRupee, Building2, KeyRound, Landmark, MapPin, Paintbrush, Phone, Plus, Scale, Search, ShieldCheck, Truck, Users, Wrench } from "lucide-react";
import SectionHeader from "@/components/ui/SectionHeader";

const q = (params) => `/search?${new URLSearchParams(params).toString()}`;

/** Top cities: tile per city with its live listing count. cities = [{ name, count }] */
export function TopCities({ cities }) {
  if (!cities?.length) return null;
  return (
    <section className="bg-white py-10 lg:py-12">
      <div className="container-page">
        <SectionHeader title="Top Cities" subtitle="Browse properties in the most searched cities" href="/search" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {cities.map((c) => (
            <Link
              key={c.name}
              href={q({ city: c.name })}
              className="card group flex flex-col items-center gap-2 p-4 text-center shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-light text-brand transition group-hover:bg-brand group-hover:text-white">
                <Building2 className="h-5 w-5" />
              </span>
              <span className="text-sm font-bold text-ink">{c.name}</span>
              <span className="text-xs text-muted">{c.count} properties</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/** How it works: three steps for tenants, plus a strip for owners. */
export function HowItWorks() {
  const steps = [
    { icon: Search, title: "Search", text: "Pick your city, area and budget. Filter by PG, flat, villa or land." },
    { icon: Phone, title: "Connect", text: "Call or enquire. Our team helps you fix a visit." },
    { icon: KeyRound, title: "Move in", text: "Visit, finalise and book your place without the hassle." },
  ];
  return (
    <section className="bg-surface py-10 lg:py-12">
      <div className="container-page">
        <SectionHeader title="How It Works" subtitle="Three simple steps to your next home" />
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="card relative p-5 shadow-card">
              <span className="absolute right-4 top-3 text-4xl font-extrabold text-brand/10">{i + 1}</span>
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-light text-brand">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-base font-bold text-ink">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Post-your-property banner with three counters and quick city links. */
export function PostPropertyBanner({ stats, cities }) {
  return (
    <section className="bg-white py-10 lg:py-12">
      <div className="container-page">
        <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-r from-navy via-brand-darker to-brand px-5 py-8 sm:px-10 sm:py-10">
          <div className="grid items-center gap-6 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="badge badge-featured w-fit">Free for owners</span>
              <h2 className="mt-3 text-2xl font-extrabold text-white sm:text-3xl">Own a property? List it free.</h2>
              <p className="mt-2 max-w-md text-sm text-white/80">
                Reach genuine tenants and buyers. Upgrade later and our sales team brings leads, arranges visits and closes bookings for you.
              </p>
              <div className="mt-5 grid max-w-md grid-cols-3 gap-3">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
                    <p className="text-xl font-extrabold text-white">{s.value}</p>
                    <p className="text-[11px] text-white/75">{s.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/list-your-property" className="btn btn-inverse rounded-full">
                  <Plus className="h-4 w-4" />
                  Post Property Free
                </Link>
                <Link href="/owner/login" className="btn rounded-full border border-white/40 text-white hover:bg-white/10">
                  Owner Login
                </Link>
              </div>
            </div>
            <div className="hidden rounded-2xl bg-white/10 p-5 ring-1 ring-white/15 lg:block">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-accent" /> Why owners choose us
              </p>
              <ul className="mt-3 space-y-2 text-sm text-white/85">
                <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> Verified tenant enquiries</li>
                <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> Dedicated sales team on the paid plan</li>
                <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> See rooms filled and vacant at a glance</li>
              </ul>
              {cities?.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {cities.slice(0, 6).map((c) => (
                    <Link key={c.name} href={q({ city: c.name })} className="rounded-full bg-white/15 px-2.5 py-1 text-xs text-white hover:bg-white/25">
                      {c.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Popular localities: numbered link lists per city, like a directory. groups = [{ city, items: [{ name, count }] }] */
export function PopularLocalities({ groups }) {
  if (!groups?.length) return null;
  return (
    <section className="bg-surface py-10 lg:py-12">
      <div className="container-page">
        <SectionHeader title="Popular Localities" subtitle="Most listed areas in each city" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map((g) => (
            <div key={g.city} className="card p-4 shadow-card">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <MapPin className="h-4 w-4 text-brand" /> {g.city}
              </h3>
              <ol className="mt-3 space-y-2">
                {g.items.map((it, i) => (
                  <li key={it.name}>
                    <Link
                      href={q({ city: g.city, locality: it.name })}
                      className="group flex items-center justify-between gap-2 text-sm text-ink/80 hover:text-brand"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-light text-[10px] font-bold text-brand">{i + 1}</span>
                        <span className="truncate">{it.name}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted">{it.count}</span>
                    </Link>
                  </li>
                ))}
              </ol>
              <Link href={q({ city: g.city })} className="link group mt-3 text-xs">
                View all in {g.city} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Services grid: quick links to the extra services the site offers. */
export function ServicesGrid() {
  const items = [
    { icon: Landmark, label: "Home Loans" },
    { icon: Truck, label: "Packers & Movers" },
    { icon: Paintbrush, label: "Interior Design" },
    { icon: Scale, label: "Legal Services" },
    { icon: BadgeIndianRupee, label: "Property Valuation" },
    { icon: Wrench, label: "Home Services" },
  ];
  return (
    <section className="bg-white py-10 lg:py-12">
      <div className="container-page">
        <SectionHeader title="Our Services" subtitle="Everything you need around your move" />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {items.map(({ icon: Icon, label }) => (
            <Link
              key={label}
              href="/search"
              className="card group flex flex-col items-center gap-2.5 p-4 text-center shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-light text-brand transition group-hover:bg-brand group-hover:text-white">
                <Icon className="h-6 w-6" />
              </span>
              <span className="text-sm font-semibold text-ink">{label}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Recent listings as compact text links, good for browsing and for search engines. items = [{ title, href, place }] */
export function RecentListings({ items }) {
  if (!items?.length) return null;
  return (
    <section className="bg-white py-10">
      <div className="container-page">
        <SectionHeader title="Recently Added" subtitle="New properties on Property Rent Wala" href="/search" />
        <ul className="mt-5 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <li key={it.href} className="min-w-0">
              <Link href={it.href} className="flex min-w-0 items-baseline gap-2 border-b border-line py-2 text-sm hover:text-brand">
                <span className="min-w-0 truncate font-medium text-ink">{it.title}</span>
                <span className="ml-auto shrink-0 text-xs text-muted">{it.place}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
