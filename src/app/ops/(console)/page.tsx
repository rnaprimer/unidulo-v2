import Link from "next/link";
import { Suspense } from "react";
import { Arrow, Icon } from "@/components/ui";
import { KINDS, STAGES, isOrderOverdue, isOverdue, labelFor } from "@/lib/records";
import { PACKAGING_TYPES, todayInIndia } from "@/lib/schemas";
import { getOverview, type ActionItem, type Overview } from "@/lib/server/ops";
import {
  Loading,
  OverdueTag,
  PageTitle,
  StatusTag,
  formatDateTime,
  formatShortDate,
  link,
  listHref,
  panel,
  recordHref,
  statusLabel,
} from "../shared";

// The console's front page: counts, the quote-request pipeline and what needs
// doing next. Every number here is counted from the database; nothing is estimated.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function OverviewPage() {
  return (
    <Suspense fallback={<Loading what="the overview" />}>
      <OverviewContent />
    </Suspense>
  );
}

async function OverviewContent() {
  // getOverview checks the owner before it reads anything.
  const data = await getOverview();
  const r = data.rfqByStatus;
  const m = data.mfrByStatus;
  const today = todayInIndia();
  const due = data.actions.filter((a) => a.next_action_due && a.next_action_due <= today).length;

  return (
    <>
      <PageTitle label="Overview" title={greeting()}>
        What&rsquo;s waiting across quote requests, manufacturer applications and orders.
      </PageTitle>

      {data.missedAlerts.length > 0 && <MissedAlerts items={data.missedAlerts} />}

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          href={listHref("rfq", "new")}
          label="New quote requests"
          value={r.new}
          note={`${r.reviewing} being reviewed`}
          highlight
          icon={<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5" />}
        />
        <StatCard
          href={listHref("rfq", "quoted")}
          label="Quoted, awaiting reply"
          value={r.quoted}
          note={`${r.closed} closed in all`}
          icon={<path d="M4 12h16M12 4v16" />}
        />
        <StatCard
          href={listHref("manufacturer", "applied")}
          label="New manufacturer applications"
          value={m.applied}
          note={`${m.approved} approved in all`}
          icon={<path d="M3 20V9l5 3V9l5 3V5h4l1 15zM3 20h18" />}
        />
        <StatCard
          href="#next-actions"
          label="Actions due today or earlier"
          value={due}
          note={`${data.actions.length} open ${data.actions.length === 1 ? "action" : "actions"} in all`}
          icon={<path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />}
        />
      </ul>
      <p className="mt-3 text-xs text-soft">
        {data.rfqLast30} quote request{data.rfqLast30 === 1 ? "" : "s"} in the last 30 days ({data.rfqPrevious30} in
        the 30 days before).
      </p>

      <Pipeline data={data} />
      <Orders data={data} />

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <NextActions items={data.actions} today={today} />
        <RecentApplications data={data} />
      </div>
    </>
  );
}

/** "Good morning" / "Good afternoon" / "Good evening", by the clock in India. */
function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()),
  );
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

function StatCard({
  href,
  label,
  value,
  note,
  icon,
  highlight = false,
}: {
  href: string;
  label: string;
  value: number;
  note: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={`block h-full rounded-[3px] border p-5 hover:border-charcoal ${highlight ? "border-sage bg-sage" : "border-hair bg-white"}`}
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-lime text-charcoal" aria-hidden="true">
          <Icon size={18}>{icon}</Icon>
        </span>
        <p className="mt-4 text-sm">{label}</p>
        <p className="mt-1 text-3xl font-medium tracking-tight tabular-nums">{value}</p>
        <p className="mt-2 text-xs text-soft">{note}</p>
      </Link>
    </li>
  );
}

function MissedAlerts({ items }: { items: ActionItem[] }) {
  return (
    <section aria-labelledby="missed" className="mt-6 rounded-[3px] border border-error bg-white p-5">
      <h2 id="missed" className="font-medium text-error">
        {items.length} alert email{items.length === 1 ? "" : "s"} didn&rsquo;t go out
      </h2>
      <p className="mt-1 text-sm text-soft">Open each record to resend its alert.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={recordHref(item.kind, item.id)} className="inline-block rounded-full border border-hair px-3 py-1 text-sm hover:border-charcoal">
              {item.reference} <span className="text-soft">· {item.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionHeading({ id, title, href, linkText }: { id: string; title: string; href?: string; linkText?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3">
      <h2 id={id} className="text-lg font-medium">
        {title}
      </h2>
      {href && (
        <Link href={href} className={`inline-flex items-center gap-2 text-sm ${link}`}>
          {linkText}
          <Arrow />
        </Link>
      )}
    </div>
  );
}

/** Quote requests as columns, one per status, newest three in each. */
function Pipeline({ data }: { data: Overview }) {
  return (
    <section aria-labelledby="pipeline" className={`${panel} mt-8 p-5`}>
      <SectionHeading id="pipeline" title="Quote request pipeline" href={listHref("rfq")} linkText="All quote requests" />
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {KINDS.rfq.statuses.map((status) => {
          const rows = data.pipeline[status];
          const total = data.rfqByStatus[status];
          return (
            <div key={status} className="rounded-[3px] bg-band p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{statusLabel(status)}</h3>
                <span className="rounded-full bg-white px-2 text-xs tabular-nums">{total}</span>
              </div>
              {rows.length === 0 ? (
                <p className="mt-3 text-xs text-soft">None</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {rows.map((row) => (
                    <li key={row.id}>
                      <Link href={recordHref("rfq", row.id)} className="block rounded-[3px] border border-hair bg-white p-3 hover:border-charcoal">
                        <p className="text-sm font-medium">{row.reference}</p>
                        <p className="mt-0.5 truncate text-xs text-soft">{row.company || row.contact_name}</p>
                        <p className="mt-1 text-xs">
                          {labelFor(PACKAGING_TYPES, row.packaging_type ?? "")} ·{" "}
                          {row.quantity?.toLocaleString("en-IN")} pcs
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {total > rows.length && (
                <Link href={listHref("rfq", status)} className={`mt-3 inline-block text-xs ${link}`}>
                  +{total - rows.length} more
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** How many orders are at each stage. Every number is counted from the database. */
function Orders({ data }: { data: Overview }) {
  const total = Object.values(data.ordersByStage).reduce((a, b) => a + b, 0);
  return (
    <section aria-labelledby="orders" className={`${panel} mt-6 p-5`}>
      <SectionHeading id="orders" title="Orders by stage" href="/ops/order" linkText="All orders" />
      {total === 0 ? (
        <p className="mt-4 text-sm text-soft">
          No orders yet. An order is made from a quote request once the buyer accepts your quote.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {Object.entries(STAGES).map(([stage, label]) => (
            <li key={stage}>
              <Link href={`/ops/order?stage=${stage}`} className="block h-full rounded-[3px] bg-band p-3 hover:bg-sage">
                <span className="block text-xs text-soft">{label}</span>
                <span className="mt-1 block text-2xl font-medium tabular-nums">{data.ordersByStage[stage]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NextActions({ items, today }: { items: ActionItem[]; today: string }) {
  return (
    <section id="next-actions" aria-labelledby="next-actions-title" className={`${panel} scroll-mt-6 p-5`}>
      <SectionHeading id="next-actions-title" title="Next actions" />
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-soft">
          No open next actions. Set one on any record&rsquo;s page and it appears here, soonest first.
        </p>
      ) : (
        <ul className="mt-4 border-t border-hair">
          {items.map((item) => {
            const overdue =
              item.kind === "order"
                ? isOrderOverdue(item.status, item.next_action_due, today)
                : isOverdue(item.kind, item.status, item.next_action_due, today);
            const dueToday = item.next_action_due === today;
            return (
              <li key={`${item.kind}-${item.id}`} className="border-b border-hair">
                <Link href={recordHref(item.kind, item.id)} className="flex items-start gap-4 py-3 hover:bg-page">
                  <span className="mt-0.5 w-14 shrink-0 text-xs text-soft tabular-nums">
                    {item.next_action_due ? formatShortDate(item.next_action_due) : "No date"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{item.next_action}</span>
                    <span className="block truncate text-xs text-soft">
                      {item.reference} · {item.name}
                    </span>
                  </span>
                  {overdue ? (
                    <OverdueTag />
                  ) : dueToday ? (
                    <span className="rounded-full bg-lime px-2 py-0.5 text-xs font-medium whitespace-nowrap">Due today</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RecentApplications({ data }: { data: Overview }) {
  const rows = data.recentApplications;
  return (
    <section aria-labelledby="applications" className={`${panel} p-5`}>
      <SectionHeading id="applications" title="Manufacturer applications" href={listHref("manufacturer")} linkText="All" />
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-soft">No applications yet.</p>
      ) : (
        <ul className="mt-4 border-t border-hair">
          {rows.map((row) => (
            <li key={row.id} className="border-b border-hair">
              <Link href={recordHref("manufacturer", row.id)} className="flex items-start justify-between gap-3 py-3 hover:bg-page">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{row.company_name}</span>
                  <span className="block text-xs text-soft">
                    {row.reference} · {formatDateTime(row.created_at)}
                  </span>
                </span>
                <StatusTag status={row.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
