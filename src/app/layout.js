import localFont from "next/font/local";
import "./globals.css";
import Navbar from "@/components/Navbar";
import SiteChrome from "@/components/SiteChrome";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/layout/MobileBottomNav";
import WhatsAppFloat from "@/components/WhatsAppFloat";
import StartupLocationPrompt from "@/components/StartupLocationPrompt";
import ConfirmHost from "@/components/ConfirmDialog";
import ListedPropertiesBridge from "@/components/ListedPropertiesBridge";
import { SITE_CONFIG } from "@/data/properties";
import { syncListedProperties } from "@/lib/listed-properties";

// Owner listings come from the database; pages are rebuilt when one changes (refreshSiteListings)
// and at most a minute later regardless.
export const revalidate = 60;

// Fonts are self-hosted (Latin subset, variable weight) so builds never depend on
// fetching from Google Fonts — that fetch was failing on the deploy server.
const geistSans = localFont({
  src: "./fonts/Geist-Latin.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "./fonts/GeistMono-Latin.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
});

const dancingScript = localFont({
  src: "./fonts/DancingScript-Latin.woff2",
  variable: "--font-dancing-script",
  weight: "400 700",
});

export const metadata = {
  title: "Property Rent Wala — Find Your Perfect Property to Rent or Buy",
  description:
    "Trusted by millions. Find verified properties to rent or buy with a hassle-free experience.",
};

export default async function RootLayout({ children }) {
  const listings = await syncListedProperties();
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${dancingScript.variable} h-full antialiased`}
    >
      {/* Browser extensions (e.g. ColorZilla's cz-shortcut-listen) add attributes to <body>; ignore those mismatches. */}
      <body className="flex min-h-full flex-col bg-surface font-sans text-ink" suppressHydrationWarning>
        <ListedPropertiesBridge listings={listings}>
          <SiteChrome>
            <Navbar />
          </SiteChrome>
          <main className="flex-1">{children}</main>
          <SiteChrome>
            <Footer />
            <MobileBottomNav />
            <WhatsAppFloat number={SITE_CONFIG.whatsappNumber || ""} />
            <StartupLocationPrompt />
          </SiteChrome>
          <ConfirmHost />
        </ListedPropertiesBridge>
      </body>
    </html>
  );
}
