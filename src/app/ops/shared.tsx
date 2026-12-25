// Pieces used across the console: the page heading, status tags and how dates are written.
import { KINDS, STAGES, labelFor, type Kind } from "@/lib/records";

/** The top of each console page: a small label, the heading and an optional line under it. */
export function PageTitle({ label, title, children }: { label?: string; title: string; children?: React.ReactNode }) {
  return (
    <div>
      {label && <p className="label">{label}</p>}
      <h1 className="display mt-2 text-3xl">{title}</h1>
      {children && <p className="mt-2 max-w-[70ch] text-sm text-soft">{children}</p>}
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p role="status" className="py-8 text-soft">
      Loading {what}…
    </p>
  );
}

const india = { timeZone: "Asia/Kolkata" } as const;

/** A moment in time, shown in India time: "12 Nov 2026, 6:21 pm". */
export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { ...india, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** A calendar date stored as YYYY-MM-DD, shown as "12 Nov 2026". No time zone is involved. */
export const formatDate = (day: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "medium" }).format(new Date(`${day}T00:00:00Z`));

/** Short date without the year, for tight spaces: "12 Nov". */
export const formatShortDate = (day: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${day}T00:00:00Z`));

/** A status in words, first letter capital: "reviewing" becomes "Reviewing". */
export const statusLabel = (status: string) => status.charAt(0).toUpperCase() + status.slice(1);

// The colour of each status tag. The word is always written too, so colour is never the only signal.
const STATUS_STYLE: Record<string, string> = {
  new: "bg-lime text-charcoal",
  applied: "bg-lime text-charcoal",
  reviewing: "bg-sage text-charcoal",
  quoted: "border border-charcoal bg-white text-charcoal",
  approved: "border border-charcoal bg-white text-charcoal",
  closed: "bg-band text-soft",
  rejected: "bg-band text-soft",
  // Quotes
  open: "bg-sage text-charcoal",
  accepted: "bg-charcoal text-white",
  declined: "bg-band text-soft",
};

export function StatusTag({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLE[status] ?? "bg-band"}`}
    >
      {statusLabel(status)}
    </span>
  );
}

export function OverdueTag() {
  return (
    <span className="inline-block rounded-full border border-error px-2 py-0.5 text-xs font-medium whitespace-nowrap text-error">
      Overdue
    </span>
  );
}

// The colour of each order stage tag. Again the word is always written too.
const STAGE_STYLE: Record<string, string> = {
  confirmed: "bg-lime text-charcoal",
  delivered: "bg-charcoal text-white",
  cancelled: "bg-band text-soft",
};

export function StageTag({ stage }: { stage: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STAGE_STYLE[stage] ?? "bg-sage text-charcoal"}`}
    >
      {labelFor(STAGES, stage)}
    </span>
  );
}

/** Where a record's own page lives. Orders live at /ops/order/<id>. */
export const recordHref = (kind: Kind | "order", id: string) => `/ops/${kind}/${id}`;

/** Where the list of one kind of record lives, optionally filtered and paged. */
export function listHref(kind: Kind, status: string | null = null, page = 1) {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/ops/${kind}${text ? `?${text}` : ""}`;
}

export const kindLabel = (kind: Kind) => KINDS[kind].label;

/** The white box most console content sits in. */
export const panel = "rounded-[3px] border border-hair bg-white";
export const link = "font-medium underline-offset-4 hover:underline";
