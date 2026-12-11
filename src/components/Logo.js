import Link from "next/link";
import Image from "next/image";

function LogoMark({ className = "h-10 w-10 text-brand" }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden>
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="M17 36V12h8.5c5.2 0 8.5 3 8.5 7.4 0 3.4-2 6-5.4 6.8V36"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="25.5" cy="19.5" r="5.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="25.5" cy="19.5" r="2" fill="currentColor" />
    </svg>
  );
}

function LogoVideo({ className = "" }) {
  return (
    <Image
      src="/logo-brand-v3.png"
      width={1404}
      height={390}
      alt="Property Rent Wala"
      className={`block h-10 w-auto max-w-[9.5rem] object-contain object-left [transform:translateZ(0)] sm:h-11 sm:max-w-[11rem] lg:h-12 lg:max-w-[13rem] ${className}`}
    />
  );
}

function LogoBrandLight({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-xl bg-brand-soft/50 px-2.5 py-1.5 ring-1 ring-brand/15 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo-brand-v3.png"
        alt="Property Rent Wala"
        className="h-9 w-auto max-w-[10rem] object-contain sm:h-10 sm:max-w-[11rem]"
      />
    </span>
  );
}

function LogoBrandHome({ className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-xl bg-white px-2.5 py-1.5 shadow-sm ring-1 ring-line/80 ${className}`}
    >
      <LogoVideo />
    </span>
  );
}

export default function Logo({ variant = "light", className = "", asLink = true }) {
  const isDark = variant === "dark";

  let content;
  if (variant === "brandLight") {
    content = <LogoBrandLight className={className} />;
  } else if (variant === "brandHome") {
    content = <LogoBrandHome className={className} />;
  } else if (variant === "brand") {
    content = <LogoVideo className={className} />;
  } else {
    content = (
      <span className={`flex items-center gap-2.5 ${className}`}>
        <LogoMark className={`h-10 w-10 shrink-0 sm:h-11 sm:w-11 ${isDark ? "text-white" : "text-brand"}`} />
        <span className="leading-none">
          <span
            className={`relative block text-[1.05rem] font-extrabold tracking-tight sm:text-lg ${
              isDark ? "text-white" : "text-brand-dark"
            }`}
          >
            PROPERTY
            <span
              className={`absolute -right-3.5 -top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full text-[6px] font-bold ${
                isDark ? "bg-white/20 text-white" : "bg-brand/15 text-brand-dark"
              }`}
            >
              TM
            </span>
          </span>
          <span
            className={`mt-0.5 block text-[0.62rem] font-bold tracking-[0.22em] sm:text-[0.68rem] ${
              isDark ? "text-white/80" : "text-brand"
            }`}
          >
            RENT WALA
          </span>
        </span>
      </span>
    );
  }

  if (!asLink) return content;

  return (
    <Link href="/" className="flex shrink-0 items-center transition-opacity hover:opacity-90">
      {content}
    </Link>
  );
}

export { LogoMark, LogoVideo };
