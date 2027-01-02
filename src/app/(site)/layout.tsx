import Image from "next/image";
import Link from "next/link";
import { OperatorName } from "@/components/legal";
import { Arrow, limeButton } from "@/components/ui";

// The public website's frame: the dark header, the page, the footer.
// Every page in this (site) folder gets it. The folder name in brackets does not
// appear in the address, so /contact is still /contact.
const nav = [
  { href: "/#manufacturing-os", label: "Manufacturing OS" },
  { href: "/#capabilities", label: "Capabilities" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/packaging", label: "Packaging" },
  { href: "/manufacturers", label: "For manufacturers" },
] as const;

const footerNav = [...nav, { href: "/quote", label: "Request a quote" }] as const;

// The pages a customer (or a payment gateway's reviewer) looks for: who runs
// the site and on what terms.
const policyNav = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms" },
  { href: "/refunds", label: "Cancellation and refunds" },
] as const;

function Logo({ className, light = false }: { className: string; light?: boolean }) {
  // The logo is a picture, so its alt text carries the name for screen readers.
  // The light version has white lettering, for the dark bar at the top.
  const src = light ? "/logo-light.png" : "/logo.png";
  return <Image src={src} alt="Unidulo" width={614} height={144} priority className={className} />;
}

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="bg-header text-white">
        {/* The links sit below the logo and quote button until all three fit on one line. */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-3 px-5 py-4 min-[360px]:gap-x-4 lg:gap-x-8">
          <Link href="/" className="shrink-0">
            <Logo light className="h-6 w-auto min-[360px]:h-7" />
          </Link>
          <nav
            aria-label="Main"
            className="order-3 flex w-full flex-wrap justify-between gap-x-1 gap-y-2 border-t border-white/15 pt-3 text-xs min-[400px]:text-[13px] sm:justify-start sm:gap-x-7 min-[54rem]:order-none min-[54rem]:w-auto min-[54rem]:flex-1 min-[54rem]:flex-nowrap min-[54rem]:justify-end min-[54rem]:gap-x-4 min-[54rem]:border-0 min-[54rem]:pt-0 min-[54rem]:whitespace-nowrap lg:gap-x-7"
          >
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="py-1 text-white/75 hover:text-white">
                {item.label}
              </Link>
            ))}
          </nav>
          <Link href="/quote" className={`${limeButton} !gap-3 !px-4 !py-2.5 lg:!gap-6 lg:!px-5`}>
            Request a quote
            <Arrow />
          </Link>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-hair bg-page">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 md:grid-cols-[2fr_2fr_1fr]">
          <div>
            <Logo className="h-7 w-auto" />
            <p className="mt-4 max-w-[26ch] text-sm text-soft">Custom manufacturing. Made simple.</p>
          </div>
          <nav aria-label="Footer" className="grid max-w-xs content-start grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {footerNav.map((item) => (
              <Link key={item.href} href={item.href} className="text-soft hover:text-charcoal">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="text-sm">
            <p className="label">Based in</p>
            <p className="mt-3">Bhubaneswar, Odisha, India</p>
            <nav aria-label="Company and policies" className="mt-8 grid gap-y-3">
              {policyNav.map((item) => (
                <Link key={item.href} href={item.href} className="text-soft hover:text-charcoal">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <div className="border-t border-hair">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 text-xs text-soft">
            <p>&copy; 2026 Unidulo. All rights reserved. Unidulo is operated by <OperatorName />.</p>
            <a href="#top" className="inline-flex items-center gap-2 hover:text-charcoal">
              Back to top
              <Arrow className="-rotate-45" />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
