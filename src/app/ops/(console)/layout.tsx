import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/ui";
import { getNavCounts, requireOwner } from "@/lib/server/ops";
import { signOut } from "../actions";
import { Loading } from "../shared";
import { SubmitButton } from "../ui";
import { ConsoleNav } from "./nav";

// Every console page reads the sign-in cookie, so it can't be built ahead of
// time; this tells Next.js not to expect instant navigation here.
export const instant = false;

// The console's frame: a dark sidebar with the links, and the page beside it.
// Nothing of the console, not even the sidebar, is sent until the owner check
// passes. Each page and server action still checks again on its own.
export default function ConsoleLayout({ children }: LayoutProps<"/ops">) {
  return (
    <Suspense fallback={<Loading what="the console" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

const icons = {
  overview: (
    <Icon size={18}>
      <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />
    </Icon>
  ),
  rfq: (
    <Icon size={18}>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4M9 12h7M9 16h5" />
    </Icon>
  ),
  manufacturer: (
    <Icon size={18}>
      <path d="M3 20V9l5 3V9l5 3V5h4l1 15zM3 20h18" />
    </Icon>
  ),
  company: (
    <Icon size={18}>
      <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a7 7 0 0 1 14 0v1M16 3.5a4 4 0 0 1 0 7M18 14a6 6 0 0 1 4 6v1" />
    </Icon>
  ),
  order: (
    <Icon size={18}>
      <path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />
    </Icon>
  ),
};

async function Shell({ children }: { children: React.ReactNode }) {
  await requireOwner();
  const counts = await getNavCounts();

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="bg-header text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 pb-4">
          <Link href="/ops" className="shrink-0">
            <Image src="/logo-light.png" alt="Unidulo" width={614} height={144} priority className="h-7 w-auto" />
          </Link>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] tracking-wide text-white/75 uppercase lg:hidden">
            Operations
          </span>
        </div>
        <p className="mx-5 hidden border-t border-white/10 pt-4 text-xs tracking-wide text-white/60 uppercase lg:block">
          Operations console
        </p>
        <div className="px-3 pb-3 lg:mt-3 lg:flex-1">
          <ConsoleNav
            items={[
              { href: "/ops", label: "Overview", icon: icons.overview },
              { href: "/ops/rfq", label: "Quote requests", count: counts.rfq, icon: icons.rfq },
              { href: "/ops/order", label: "Orders", count: counts.order, icon: icons.order },
              { href: "/ops/manufacturer", label: "Manufacturers", count: counts.manufacturer, icon: icons.manufacturer },
              { href: "/ops/company", label: "Companies", icon: icons.company },
            ]}
          />
        </div>
        <div className="hidden border-t border-white/10 px-5 py-4 text-sm lg:block">
          <Link href="/" className="text-white/75 hover:text-white">
            View the website
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-hair bg-page px-5 py-3 sm:px-8">
          <p className="text-sm text-soft">{todayLine()}</p>
          <form action={signOut}>
            <SubmitButton quiet busy="Signing out…">
              Sign out
            </SubmitButton>
          </form>
        </header>
        <main id="main" className="flex-1 px-5 py-8 sm:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

/** "Wednesday, 25 December 2026" in India time. */
function todayLine() {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full" }).format(new Date());
}
