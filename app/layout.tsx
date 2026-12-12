import type { Metadata } from "next";
import {
  Cormorant_Garamond,
  Fraunces,
  Great_Vibes,
  Inter,
} from "next/font/google";
import { SITE_URL, STORE_DESCRIPTION, STORE_LANG, STORE_NAME } from "@/lib/config";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-inter",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-fraunces",
});

const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
  variable: "--font-great-vibes",
});

// Only the medium italic weight is used by the logo subtitle and notebook.
// Decorative fonts are not preloaded so they stay off the critical path.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500"],
  style: ["italic"],
  display: "swap",
  preload: false,
  variable: "--font-cormorant",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: STORE_NAME,
    template: `%s · ${STORE_NAME}`,
  },
  description: STORE_DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: STORE_NAME,
    title: STORE_NAME,
    description: STORE_DESCRIPTION,
    url: "/",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang={STORE_LANG}
      className={`${inter.variable} ${fraunces.variable} ${greatVibes.variable} ${cormorant.variable}`}
    >
      <head>
        <link rel="preconnect" href="https://res.cloudinary.com" />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
