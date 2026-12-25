import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "./globals.css";

// The root of every page: the public site, the console and its sign-in page.
// The site's header and footer live in (site)/layout.tsx; the console's frame in
// ops/(console)/layout.tsx.

// The site's typeface. Next.js downloads it when the site is built and serves
// it from our own address, so visitors never contact Google.
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://www.unidulo.com"),
  title: { default: "Unidulo: custom manufacturing, made to your spec", template: "%s | Unidulo" },
  description:
    "Tell us the packaging you need. Unidulo finds a manufacturer in India that fits your size, material and quantity, and manages the order with you.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${dmSans.variable} h-full antialiased`}>
      <body id="top" className="flex min-h-full flex-col">
        {children}
      </body>
    </html>
  );
}
