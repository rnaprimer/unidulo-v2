"use client";

// The console's sidebar links. This is browser code only so the link for the
// page you're on can be highlighted; it shows nothing it isn't handed.
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; count?: number; icon: React.ReactNode };

export function ConsoleNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Console" className="flex flex-wrap gap-1 lg:flex-col">
      {items.map((item) => {
        // The overview is only "current" on /ops itself; the others also cover their record pages.
        const on = item.href === "/ops" ? path === "/ops" : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-[3px] px-3 py-2.5 text-sm whitespace-nowrap ${
              on ? "bg-lime font-medium text-charcoal" : "text-white/75 hover:bg-white/10 hover:text-white"
            }`}
          >
            {item.icon}
            <span className="flex-1">{item.label}</span>
            {item.count !== undefined && item.count > 0 && (
              <span
                className={`rounded-full px-2 text-xs tabular-nums ${on ? "bg-charcoal text-lime" : "bg-white/15 text-white"}`}
              >
                <span className="sr-only">, </span>
                {item.count}
                <span className="sr-only"> open</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
