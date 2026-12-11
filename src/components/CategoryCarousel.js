import Link from "next/link";
import SectionHeader from "@/components/ui/SectionHeader";
import { PROPERTY_CATEGORIES, categoryHref } from "@/data/categories";
import {
  ART_CIRCLE_STYLE as CIRCLE_STYLE,
  CATEGORY_ART,
} from "@/components/CategoryIllustrations";
import CitySelect from "@/components/home/CitySelect";

const CATEGORIES = PROPERTY_CATEGORIES.map((c) => ({
  title: c.label,
  Art: CATEGORY_ART[c.key],
  href: categoryHref(c),
}));

/** Category tiles: round line-art illustration with the label underneath. */
export default function CategoryCarousel() {
  return (
    <section className="bg-white pb-2 pt-4 md:pb-10 lg:py-12">
      <div className="container-page">
        <CitySelect />

        {/*
          Phones skip "Explore by Category" for now: tapping a city above already opens every category.
          Tablet: 5 per row. Laptop: all 9 in one row.
        */}
        <div className="hidden md:block">
          <SectionHeader
            title="Explore by Category"
            subtitle="Find the right space for your lifestyle"
            href="/search?listingType=RENT"
            linkLabel="All properties"
          />

          <ul className="mt-6 grid grid-cols-5 gap-4 lg:grid-cols-9 lg:gap-5">
            {CATEGORIES.map(({ title, Art, href }) => (
              <li key={title}>
                <Link
                  href={href}
                  className="group flex flex-col items-center gap-2.5 text-center outline-none"
                >
                  <span
                    className="flex aspect-square items-center justify-center rounded-full ring-1 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-card-hover group-focus-visible:ring-4 w-full max-w-28"
                    style={CIRCLE_STYLE}
                  >
                    <Art
                      className="transition duration-300 group-hover:scale-110"
                      style={{ width: "58%", height: "58%" }}
                    />
                  </span>
                  <span className="text-xs font-medium leading-tight text-ink/80 transition group-hover:text-brand">
                    {title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
