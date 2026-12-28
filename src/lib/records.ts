// Rules for the two kinds of record the owner's console works with: quote
// requests and manufacturer applications. Nothing here touches the network or
// the database, so every rule in this file can be tested on its own.
import { z } from "zod";
import {
  FINISHES,
  MATERIALS,
  PACKAGING_TYPES,
  PRINT_COLOURS,
  todayInIndia,
} from "./schemas";

export const KINDS = {
  rfq: {
    table: "rfqs",
    noteColumn: "rfq_id",
    label: "Quote requests",
    singular: "Quote request",
    // Must match the CHECK constraint on rfqs.status in the database.
    statuses: ["new", "reviewing", "quoted", "closed"],
    // A record in one of these states is finished, so it can't be overdue.
    finished: ["closed"],
  },
  manufacturer: {
    table: "manufacturer_applications",
    noteColumn: "manufacturer_application_id",
    label: "Manufacturer applications",
    singular: "Manufacturer application",
    statuses: ["applied", "reviewing", "approved", "rejected"],
    finished: ["rejected"],
  },
} as const;

export type Kind = keyof typeof KINDS;

export const isKind = (value: unknown): value is Kind =>
  value === "rfq" || value === "manufacturer";

export const isStatus = (kind: Kind, value: unknown): value is string =>
  typeof value === "string" && (KINDS[kind].statuses as readonly string[]).includes(value);

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** The signed-in user is the owner only if an owner is configured and the ids match. */
export const isOwner = (userId: string | undefined, ownerId: string | undefined): boolean =>
  Boolean(userId) && Boolean(ownerId) && userId === ownerId?.trim();

// --- Paging ---------------------------------------------------------------

export const PAGE_SIZE = 25;

/** Reads ?page= from the address. Anything that isn't a whole number from 1 up becomes 1. */
export function parsePage(value: unknown): number {
  const n = typeof value === "string" && /^\d{1,6}$/.test(value) ? Number(value) : 1;
  return n >= 1 ? n : 1;
}

/** First and last row numbers (counting from 0) for a page, as the database wants them. */
export function pageRange(page: number): { from: number; to: number } {
  const from = (page - 1) * PAGE_SIZE;
  return { from, to: from + PAGE_SIZE - 1 };
}

export const pageCount = (total: number): number => Math.max(1, Math.ceil(total / PAGE_SIZE));

// --- Next action ------------------------------------------------------------

/** Overdue means: has a due date, that date is before today in India, and the record isn't finished. */
export function isOverdue(
  kind: Kind,
  status: string,
  due: string | null,
  today: string = todayInIndia(),
): boolean {
  if (!due) return false;
  if ((KINDS[kind].finished as readonly string[]).includes(status)) return false;
  return due < today;
}

export const nextActionSchema = z.object({
  nextAction: z.string().trim().max(200, "Keep the next action under 200 characters"),
  due: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date"),
});

export const noteSchema = z
  .string()
  .trim()
  .min(1, "Write something before saving the note")
  .max(4000, "Keep a note under 4000 characters");

// --- Rows as the database stores them -----------------------------------------

type Common = {
  id: string;
  reference: string;
  status: string;
  contact_name: string;
  email: string;
  phone: string;
  next_action: string;
  next_action_due: string | null;
  notified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RfqRow = Common & {
  packaging_type: string;
  intended_use: string;
  length: number;
  width: number;
  height: number;
  unit: string;
  dimension_basis: string;
  material: string;
  print_colours: string;
  finishing: string[];
  quantity: number;
  delivery_city: string;
  delivery_state: string;
  required_by: string | null;
  notes: string;
  company: string;
};

export type ManufacturerRow = Common & {
  company_name: string;
  city: string;
  state: string;
  products: string[];
  minimum_order: string;
  capabilities: string;
};

export type RecordRow<K extends Kind = Kind> = K extends "rfq" ? RfqRow : ManufacturerRow;

/** Turns a stored code such as "mailer_box" into the wording the customer saw. */
export const labelFor = (labels: Record<string, string>, key: string): string => labels[key] ?? key;

// --- The owner's alert email ----------------------------------------------------

export type Alert = { subject: string; lines: [string, unknown][] };

/**
 * The alert email for a saved record, built only from what is in the database.
 * The first send and a later resend both use this, so they always match.
 * Console notes are deliberately not part of it.
 */
export function alertEmail(kind: Kind, row: RfqRow | ManufacturerRow): Alert {
  if (kind === "rfq") {
    const r = row as RfqRow;
    const packaging = labelFor(PACKAGING_TYPES, r.packaging_type);
    return {
      subject: `New RFQ ${r.reference}: ${r.quantity} x ${packaging}`,
      lines: [
        ["Reference", r.reference],
        ["Packaging", packaging],
        ["For", r.intended_use],
        ["Size", `${r.length} x ${r.width} x ${r.height} ${r.unit} (${r.dimension_basis})`],
        ["Material", labelFor(MATERIALS, r.material)],
        ["Printing", labelFor(PRINT_COLOURS, r.print_colours)],
        ["Finishing", r.finishing.map((f) => labelFor(FINISHES, f))],
        ["Quantity", r.quantity],
        ["Deliver to", `${r.delivery_city}, ${r.delivery_state}`],
        ["Required by", r.required_by],
        ["Notes", r.notes],
        ["Name", r.contact_name],
        ["Company", r.company],
        ["Email", r.email],
        ["Phone", r.phone],
      ],
    };
  }
  const m = row as ManufacturerRow;
  return {
    subject: `New manufacturer application ${m.reference}: ${m.company_name}`,
    lines: [
      ["Reference", m.reference],
      ["Company", m.company_name],
      ["Contact", m.contact_name],
      ["Email", m.email],
      ["Phone", m.phone],
      ["Location", `${m.city}, ${m.state}`],
      ["Makes", m.products.map((p) => labelFor(PACKAGING_TYPES, p))],
      ["Minimum order", m.minimum_order],
      ["Capabilities", m.capabilities],
    ],
  };
}

/** The plain-text body of an alert: one "Label: value" line per filled-in field. */
export function alertText(lines: [string, unknown][]): string {
  return lines
    .filter(([, value]) => value !== "" && value != null && !(Array.isArray(value) && value.length === 0))
    .map(([label, value]) => `${label}: ${Array.isArray(value) ? value.join(", ") : value}`)
    .join("\n");
}

// --- Quotes and orders (phase 2) -------------------------------------------------

/** The stages an order moves through. Must match the CHECK rules on orders.stage and order_stages.stage. */
export const STAGES = {
  confirmed: "Confirmed",
  artwork_approved: "Artwork approved",
  in_production: "In production",
  quality_check: "Quality check",
  dispatched: "Dispatched",
  delivered: "Delivered",
  cancelled: "Cancelled",
} as const;

export type Stage = keyof typeof STAGES;

export const isStage = (value: unknown): value is Stage =>
  typeof value === "string" && Object.hasOwn(STAGES, value);

/** An order in one of these stages needs nothing more, so it can't be overdue. */
export const FINISHED_STAGES: readonly Stage[] = ["delivered", "cancelled"];

export const isOrderOverdue = (stage: string, due: string | null, today: string = todayInIndia()): boolean =>
  Boolean(due) && !FINISHED_STAGES.includes(stage as Stage) && (due as string) < today;

/** The largest amount a quote can hold: Rs 100 crore, in paise. Matches the database rule. */
export const MAX_PAISE = 100_000_000_000;

/**
 * Reads an amount in rupees as typed ("48000", "48,000", "Rs 48,000.50") and
 * returns whole paise, or null if it isn't a sensible amount. Works on the
 * digits as text, so no rounding error can creep in.
 */
export function parseRupees(text: string): number | null {
  const cleaned = text.trim().replace(/^(₹|rs\.?)\s*/i, "").replace(/,/g, "");
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const paise = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return paise > 0 && paise <= MAX_PAISE ? paise : null;
}

/** Whole paise shown as rupees the Indian way: 4800000 becomes "₹48,000". */
export const formatRupees = (paise: number): string =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(
    paise / 100,
  );

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date");

/** A quote as typed into the console. The amount is checked separately with parseRupees. */
export const quoteSchema = z.object({
  amount: z.string().refine((v) => parseRupees(v) !== null, "Enter an amount in rupees, more than zero"),
  leadTimeDays: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) >= 1 && Number(v) <= 365), "Lead time is 1 to 365 days"),
  validUntil: optionalDate,
  note: z.string().trim().max(1000, "Keep the quote note under 1000 characters"),
});

/** Moving an order to a stage, with an optional short note. */
export const stageChangeSchema = z.object({
  stage: z.string().refine(isStage, "Choose one of the stages"),
  note: z.string().trim().max(500, "Keep the stage note under 500 characters"),
});

/** How much Unidulo keeps between the manufacturer's price and the buyer's price. */
export function margin(buyerPaise: number, manufacturerPaise: number): { paise: number; percent: number } {
  const paise = buyerPaise - manufacturerPaise;
  return { paise, percent: buyerPaise > 0 ? Math.round((paise / buyerPaise) * 1000) / 10 : 0 };
}

// --- Accounts for buyers and manufacturers (phase 3) ----------------------------

/** Whether a person may sign in. Must match the CHECK rule on people.access. */
export const ACCESS = {
  none: "Not invited",
  on: "Can sign in",
  off: "Access turned off",
} as const;
export type Access = keyof typeof ACCESS;

export const COMPANY_KINDS = { buyer: "Buyer", manufacturer: "Manufacturer" } as const;
export const isCompanyKind = (value: unknown): value is keyof typeof COMPANY_KINDS =>
  typeof value === "string" && Object.hasOwn(COMPANY_KINDS, value);

/** The email typed on the sign-in page, cleaned up. Case doesn't matter for email addresses here. */
export const signInEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(200, "That email address is too long")
  .pipe(z.email("Enter the email address you were invited with"));

/** The six-digit code from a sign-in email. Spaces are forgiven. */
export const signInCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s+/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "The code is the six digits from the email"));

/** A session token as the server hands it out: 32 random bytes, written in base64url. */
export const isSessionToken = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);

export type Email = { subject: string; text: string };

/** The email a person gets when the owner invites them. It holds no link that signs anyone in. */
export function inviteEmail(p: { name: string; email: string; company: string; siteUrl: string }): Email {
  return {
    subject: "You can now sign in to Unidulo",
    text: [
      `Hello ${p.name},`,
      "",
      `Unidulo has set up an account for you at ${p.company}.`,
      "",
      `To sign in, go to ${p.siteUrl}/account/login and enter this email address (${p.email}). We'll email you a sign-in link. There is no password.`,
      "",
      "If you weren't expecting this, you can ignore this email.",
      "",
      "Unidulo",
    ].join("\n"),
  };
}

/** The email with a one-time sign-in link and code. */
export function signInEmail(p: { name: string; link: string; code: string }): Email {
  return {
    subject: "Your Unidulo sign-in link",
    text: [
      `Hello ${p.name},`,
      "",
      "Sign in to your Unidulo account with this link:",
      p.link,
      "",
      `Or enter this code on the sign-in page: ${p.code}`,
      "",
      "The link and the code work once, within the next hour. If you didn't ask to sign in, you can ignore this email: nobody can sign in without it.",
      "",
      "Unidulo",
    ].join("\n"),
  };
}

// --- What a buyer sees in their account (phase 4) ---------------------------------

/** A quote request's status, in the words a buyer sees. */
export const BUYER_REQUEST_STATUS: Record<string, string> = {
  new: "Received",
  reviewing: "Being reviewed",
  quoted: "Quoted",
  closed: "Closed",
};

/**
 * A quote's state, in the words a buyer or manufacturer sees. An open quote whose "valid until"
 * date has passed is shown as expired, because it can no longer be taken up.
 */
export function quoteState(
  status: "open" | "accepted" | "declined",
  validUntil: string | null,
  today: string = todayInIndia(),
): string {
  if (status === "accepted") return "Accepted";
  if (status === "declined") return "Declined";
  return validUntil && validUntil < today ? "Expired" : "Open";
}
