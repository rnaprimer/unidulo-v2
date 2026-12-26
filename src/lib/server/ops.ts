// Server-only code for the owner's console at /ops: who is allowed in, and the
// database reads the console pages need. Nothing here ever runs in the browser.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  FINISHED_STAGES,
  KINDS,
  STAGES,
  isOwner,
  isUuid,
  pageRange,
  type Kind,
  type ManufacturerRow,
  type RecordRow,
  type RfqRow,
} from "@/lib/records";
import { database } from "@/lib/server/submit";

// The sign-in cookie. It is only ever sent to /ops, and scripts in the browser
// can't read it. It holds the session token Supabase issued at sign-in.
const SESSION_COOKIE = "ops_session";
// The cookie outlives the session on purpose: an old cookie is how we can tell
// "your session ended" apart from "you never signed in".
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export const LOGIN_PATH = "/ops/login";

/** A separate Supabase connection used only to check sign-ins, never to read data. */
function authClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth;
}

/**
 * The gate. Every /ops page and every /ops server action calls this first.
 * It returns only if the request carries a live session that belongs to the
 * owner. Anyone else is sent to the login page and nothing after it runs.
 */
export async function requireOwner(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) redirect(LOGIN_PATH);

  const auth = authClient();
  const ownerId = process.env.OWNER_USER_ID;
  if (!auth || !ownerId) {
    console.error("Console is not configured: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or OWNER_USER_ID missing");
    redirect(LOGIN_PATH);
  }

  // Ask Supabase whether this session is still good. This is a network call on
  // purpose: a token that merely looks valid is not trusted. One page load asks
  // several times (the frame, the page, each box), so the answer is shared
  // within that one request; the next request asks Supabase again.
  const { data, error } = await checkSession(token);
  if (error) {
    // 4xx means Supabase rejected the session (expired or signed out).
    if (error.status && error.status >= 400 && error.status < 500) redirect(`${LOGIN_PATH}?expired=1`);
    throw new Error("Could not check your sign-in with Supabase. Try again in a minute.");
  }
  // A real Supabase user who isn't the owner gets exactly what a stranger gets.
  if (!isOwner(data.user?.id, ownerId)) redirect(LOGIN_PATH);
}

/** Asks Supabase about a session token, at most once per request for the same token. */
const checkSession = cache(async (token: string) => {
  const auth = authClient();
  if (!auth) throw new Error("Console is not configured.");
  return auth.getUser(token);
});

/** Checks an email and password. Starts a session only if they belong to the owner. */
export async function signInOwner(email: string, password: string): Promise<boolean> {
  const auth = authClient();
  const ownerId = process.env.OWNER_USER_ID;
  if (!auth || !ownerId) {
    console.error("Console is not configured: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY or OWNER_USER_ID missing");
    return false;
  }
  const { data, error } = await auth.signInWithPassword({ email, password });
  if (error || !data.session) return false;
  if (!isOwner(data.user?.id, ownerId)) {
    // Right password, wrong person: end the session we just created and say no.
    await auth.admin.signOut(data.session.access_token, "local").catch(() => {});
    return false;
  }
  (await cookies()).set(SESSION_COOKIE, data.session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/ops",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  });
  return true;
}

/** Ends the session at Supabase and removes the cookie. */
export async function signOutOwner(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  // "local" ends this one session only, so signing out on a phone leaves a laptop signed in.
  if (token) await authClient()?.admin.signOut(token, "local").catch(() => {});
  // Deleting needs the same path the cookie was set with.
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/ops", maxAge: 0 });
}

/** The database connection for console code. Callers must have passed requireOwner() first. */
export function opsDb() {
  const db = database();
  if (!db) throw new Error("The database is not configured on the server.");
  return db;
}

// --- Reads ----------------------------------------------------------------------

const LIST_COLUMNS = {
  rfq: "id, reference, created_at, status, contact_name, company, packaging_type, quantity, next_action, next_action_due, notified_at",
  manufacturer:
    "id, reference, created_at, status, contact_name, company_name, products, next_action, next_action_due, notified_at",
} as const;

export type ListRow = {
  id: string;
  reference: string;
  created_at: string;
  status: string;
  contact_name: string;
  company?: string;
  company_name?: string;
  packaging_type?: string;
  quantity?: number;
  products?: string[];
  next_action: string;
  next_action_due: string | null;
  notified_at: string | null;
};

/** One page of records, newest first, optionally only those in one status. */
export async function listRecords(
  kind: Kind,
  status: string | null,
  page: number,
): Promise<{ rows: ListRow[]; total: number }> {
  await requireOwner();
  const { from, to } = pageRange(page);
  let query = opsDb()
    .from(KINDS[kind].table)
    .select(LIST_COLUMNS[kind], { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (status) query = query.eq("status", status);
  const { data, count, error } = await query;
  // PGRST103: the page asked for is past the last row. Treat it as an empty page.
  if (error && error.code !== "PGRST103") throw new Error(`Could not load the list: ${error.message}`);
  return { rows: (data ?? []) as unknown as ListRow[], total: count ?? 0 };
}

export type Note = { id: string; body: string; created_at: string };

/** One record with its notes, newest note first. Shows "not found" for an unknown id. */
export async function getRecord<K extends Kind>(
  kind: K,
  id: string,
): Promise<{ row: RecordRow<K>; notes: Note[] }> {
  await requireOwner();
  if (!isUuid(id)) notFound();
  const db = opsDb();
  const [record, notes] = await Promise.all([
    db.from(KINDS[kind].table).select("*").eq("id", id).maybeSingle(),
    db
      .from("notes")
      .select("id, body, created_at")
      .eq(KINDS[kind].noteColumn, id)
      .order("created_at", { ascending: false }),
  ]);
  if (record.error) throw new Error(`Could not load the record: ${record.error.message}`);
  if (notes.error) throw new Error(`Could not load the notes: ${notes.error.message}`);
  if (!record.data) notFound();
  return { row: record.data as RfqRow | ManufacturerRow as RecordRow<K>, notes: notes.data as Note[] };
}

// --- The overview page ------------------------------------------------------------

export type ActionItem = {
  kind: Kind | "order";
  id: string;
  reference: string;
  name: string;
  status: string;
  next_action: string;
  next_action_due: string | null;
};

export type Overview = {
  /** How many quote requests are in each status. */
  rfqByStatus: Record<string, number>;
  /** How many manufacturer applications are in each status. */
  mfrByStatus: Record<string, number>;
  /** Quote requests received in the last 30 days, and in the 30 days before that. */
  rfqLast30: number;
  rfqPrevious30: number;
  /** The three newest quote requests in each status, for the pipeline board. */
  pipeline: Record<string, ListRow[]>;
  /** Open records that have a next action, soonest due first (no date last). */
  actions: ActionItem[];
  /** Records whose alert email never went out. */
  missedAlerts: ActionItem[];
  /** The five newest manufacturer applications. */
  recentApplications: ListRow[];
  /** How many orders are at each stage. */
  ordersByStage: Record<string, number>;
};

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Everything the overview shows, read in one go. Only counts and short lists: no notes. */
export async function getOverview(): Promise<Overview> {
  await requireOwner();
  const db = opsDb();
  // How many rows in a table match: one status, and/or created within a time window.
  const count = async (table: string, where: { status?: string; since?: string; before?: string }) => {
    let q = db.from(table).select("id", { count: "exact", head: true });
    if (where.status) q = q.eq("status", where.status);
    if (where.since) q = q.gte("created_at", where.since);
    if (where.before) q = q.lt("created_at", where.before);
    const { count: n, error } = await q;
    if (error) throw new Error(`Could not count records: ${error.message}`);
    return n ?? 0;
  };
  const rows = async (q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(`Could not load the overview: ${error.message}`);
    return (data ?? []) as ListRow[];
  };

  const rfqStatuses = KINDS.rfq.statuses;
  const mfrStatuses = KINDS.manufacturer.statuses;
  const openActions = (kind: Kind) =>
    rows(
      db
        .from(KINDS[kind].table)
        .select(LIST_COLUMNS[kind])
        .neq("next_action", "")
        .not("status", "in", `(${KINDS[kind].finished.join(",")})`)
        .order("next_action_due", { ascending: true, nullsFirst: false })
        .limit(8),
    );
  const missed = (kind: Kind) =>
    rows(
      db
        .from(KINDS[kind].table)
        .select(LIST_COLUMNS[kind])
        .is("notified_at", null)
        .order("created_at", { ascending: false })
        .limit(5),
    );

  const stages = Object.keys(STAGES);
  const orderStageCount = async (stage: string) => {
    const { count: n, error } = await db.from("orders").select("id", { count: "exact", head: true }).eq("stage", stage);
    if (error) throw new Error(`Could not count orders: ${error.message}`);
    return n ?? 0;
  };
  const orderActions = async (): Promise<ActionItem[]> => {
    const orders = await read<Pick<OrderRow, "id" | "reference" | "stage" | "next_action" | "next_action_due" | "buyer_company_id">[]>(
      "the order actions",
      db
        .from("orders")
        .select("id, reference, stage, next_action, next_action_due, buyer_company_id")
        .neq("next_action", "")
        .not("stage", "in", `(${FINISHED_STAGES.join(",")})`)
        .order("next_action_due", { ascending: true, nullsFirst: false })
        .limit(8),
    );
    if (orders.length === 0) return [];
    const names = await read<Pick<Company, "id" | "name">[]>(
      "the companies",
      db.from("companies").select("id, name").in("id", orders.map((o) => o.buyer_company_id)),
    );
    const name = new Map(names.map((c) => [c.id, c.name]));
    return orders.map((o) => ({
      kind: "order" as const,
      id: o.id,
      reference: o.reference,
      name: name.get(o.buyer_company_id) ?? "",
      status: o.stage,
      next_action: o.next_action,
      next_action_due: o.next_action_due,
    }));
  };

  const [rfqCounts, mfrCounts, last30, previous30, pipelineRows, rfqActions, mfrActions, rfqMissed, mfrMissed, recent, stageCounts, ordActions] =
    await Promise.all([
      Promise.all(rfqStatuses.map((s) => count("rfqs", { status: s }))),
      Promise.all(mfrStatuses.map((s) => count("manufacturer_applications", { status: s }))),
      count("rfqs", { since: daysAgo(30) }),
      count("rfqs", { since: daysAgo(60), before: daysAgo(30) }),
      Promise.all(
        rfqStatuses.map((s) =>
          rows(db.from("rfqs").select(LIST_COLUMNS.rfq).eq("status", s).order("created_at", { ascending: false }).limit(3)),
        ),
      ),
      openActions("rfq"),
      openActions("manufacturer"),
      missed("rfq"),
      missed("manufacturer"),
      rows(
        db.from("manufacturer_applications").select(LIST_COLUMNS.manufacturer).order("created_at", { ascending: false }).limit(5),
      ),
      Promise.all(stages.map(orderStageCount)),
      orderActions(),
    ]);

  const toItem = (kind: Kind) => (row: ListRow): ActionItem => ({
    kind,
    id: row.id,
    reference: row.reference,
    name: (kind === "rfq" ? row.company : row.company_name) || row.contact_name,
    status: row.status,
    next_action: row.next_action,
    next_action_due: row.next_action_due,
  });
  // Soonest due first; records with an action but no date go last.
  const byDue = (a: ActionItem, b: ActionItem) =>
    (a.next_action_due ?? "9999-12-31").localeCompare(b.next_action_due ?? "9999-12-31");

  return {
    rfqByStatus: Object.fromEntries(rfqStatuses.map((s, i) => [s, rfqCounts[i]])),
    mfrByStatus: Object.fromEntries(mfrStatuses.map((s, i) => [s, mfrCounts[i]])),
    rfqLast30: last30,
    rfqPrevious30: previous30,
    pipeline: Object.fromEntries(rfqStatuses.map((s, i) => [s, pipelineRows[i]])),
    actions: [...rfqActions.map(toItem("rfq")), ...mfrActions.map(toItem("manufacturer")), ...ordActions].sort(byDue).slice(0, 8),
    missedAlerts: [...rfqMissed.map(toItem("rfq")), ...mfrMissed.map(toItem("manufacturer"))],
    recentApplications: recent,
    ordersByStage: Object.fromEntries(stages.map((s, i) => [s, stageCounts[i]])),
  };
}

/** The small numbers beside the sidebar links: records that still need the owner. */
export async function getNavCounts(): Promise<{ rfq: number; manufacturer: number; order: number }> {
  await requireOwner();
  const db = opsDb();
  const [rfq, manufacturer, order] = await Promise.all([
    db.from("rfqs").select("id", { count: "exact", head: true }).in("status", ["new", "reviewing"]),
    db.from("manufacturer_applications").select("id", { count: "exact", head: true }).in("status", ["applied", "reviewing"]),
    db.from("orders").select("id", { count: "exact", head: true }).not("stage", "in", `(${FINISHED_STAGES.join(",")})`),
  ]);
  if (rfq.error || manufacturer.error || order.error) throw new Error("Could not count open records.");
  return { rfq: rfq.count ?? 0, manufacturer: manufacturer.count ?? 0, order: order.count ?? 0 };
}

// --- Companies, quotes and orders (phase 2) ------------------------------------------

export type Company = {
  id: string;
  kind: "buyer" | "manufacturer";
  name: string;
  city: string;
  state: string;
  manufacturer_application_id: string | null;
  created_at: string;
};
export type Person = { id: string; company_id: string; name: string; email: string; phone: string };
export type Quote = {
  id: string;
  rfq_id: string;
  side: "manufacturer" | "buyer";
  manufacturer_id: string | null;
  based_on_quote_id: string | null;
  amount_paise: number;
  lead_time_days: number | null;
  valid_until: string | null;
  status: "open" | "accepted" | "declined";
  note: string;
  created_at: string;
};
export type OrderRow = {
  id: string;
  reference: string;
  rfq_id: string;
  buyer_quote_id: string;
  buyer_company_id: string;
  manufacturer_company_id: string;
  stage: string;
  next_action: string;
  next_action_due: string | null;
  created_at: string;
  updated_at: string;
};
export type StageEvent = { id: string; stage: string; note: string; created_at: string };

const COMPANY_COLUMNS = "id, kind, name, city, state, manufacturer_application_id, created_at";
const QUOTE_COLUMNS =
  "id, rfq_id, side, manufacturer_id, based_on_quote_id, amount_paise, lead_time_days, valid_until, status, note, created_at";
const ORDER_COLUMNS =
  "id, reference, rfq_id, buyer_quote_id, buyer_company_id, manufacturer_company_id, stage, next_action, next_action_due, created_at, updated_at";

/** Reads rows and turns a database error into a plain message. */
async function read<T>(what: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
  return data as T;
}

/** Every manufacturer company, by name. Used to pick who a quote is from. */
async function manufacturerCompanies(): Promise<Company[]> {
  return read("the manufacturers", opsDb().from("companies").select(COMPANY_COLUMNS).eq("kind", "manufacturer").order("name"));
}

/** What the quotes part of a quote request's page needs. */
export async function getRfqDeals(rfqId: string): Promise<{
  quotes: Quote[];
  manufacturers: Company[];
  order: Pick<OrderRow, "id" | "reference" | "stage"> | null;
}> {
  await requireOwner();
  if (!isUuid(rfqId)) notFound();
  const db = opsDb();
  const [quotes, manufacturers, order] = await Promise.all([
    read<Quote[]>("the quotes", db.from("quotes").select(QUOTE_COLUMNS).eq("rfq_id", rfqId).order("created_at")),
    manufacturerCompanies(),
    read<Pick<OrderRow, "id" | "reference" | "stage"> | null>(
      "the order",
      db.from("orders").select("id, reference, stage").eq("rfq_id", rfqId).maybeSingle(),
    ),
  ]);
  return { quotes, manufacturers, order };
}

/** The manufacturer company made from an application, if there is one yet. */
export async function getCompanyForApplication(applicationId: string): Promise<Company | null> {
  await requireOwner();
  if (!isUuid(applicationId)) notFound();
  return read(
    "the manufacturer company",
    opsDb().from("companies").select(COMPANY_COLUMNS).eq("manufacturer_application_id", applicationId).maybeSingle(),
  );
}

export type OrderListRow = OrderRow & {
  buyer: string;
  manufacturer: string;
  rfqReference: string;
  packaging_type: string;
  quantity: number;
  amount_paise: number;
};

/** One page of orders, newest first, optionally only those at one stage. */
export async function listOrders(stage: string | null, page: number): Promise<{ rows: OrderListRow[]; total: number }> {
  await requireOwner();
  const db = opsDb();
  const { from, to } = pageRange(page);
  let query = db.from("orders").select(ORDER_COLUMNS, { count: "exact" }).order("created_at", { ascending: false }).range(from, to);
  if (stage) query = query.eq("stage", stage);
  const { data, count, error } = await query;
  if (error && error.code !== "PGRST103") throw new Error(`Could not load the orders: ${error.message}`);
  const orders = (data ?? []) as OrderRow[];
  if (orders.length === 0) return { rows: [], total: count ?? 0 };

  // The names, product and price shown in each row live in other tables.
  const [companies, rfqs, quotes] = await Promise.all([
    read<Pick<Company, "id" | "name">[]>(
      "the companies",
      db.from("companies").select("id, name").in("id", orders.flatMap((o) => [o.buyer_company_id, o.manufacturer_company_id])),
    ),
    read<{ id: string; reference: string; packaging_type: string; quantity: number }[]>(
      "the quote requests",
      db.from("rfqs").select("id, reference, packaging_type, quantity").in("id", orders.map((o) => o.rfq_id)),
    ),
    read<Pick<Quote, "id" | "amount_paise">[]>(
      "the quotes",
      db.from("quotes").select("id, amount_paise").in("id", orders.map((o) => o.buyer_quote_id)),
    ),
  ]);
  const name = new Map(companies.map((c) => [c.id, c.name]));
  const rfq = new Map(rfqs.map((r) => [r.id, r]));
  const amount = new Map(quotes.map((q) => [q.id, q.amount_paise]));
  return {
    rows: orders.map((o) => ({
      ...o,
      buyer: name.get(o.buyer_company_id) ?? "",
      manufacturer: name.get(o.manufacturer_company_id) ?? "",
      rfqReference: rfq.get(o.rfq_id)?.reference ?? "",
      packaging_type: rfq.get(o.rfq_id)?.packaging_type ?? "",
      quantity: rfq.get(o.rfq_id)?.quantity ?? 0,
      amount_paise: amount.get(o.buyer_quote_id) ?? 0,
    })),
    total: count ?? 0,
  };
}

export type OrderDetail = {
  order: OrderRow;
  rfq: RfqRow;
  buyerQuote: Quote;
  manufacturerQuote: Quote;
  buyer: Company;
  buyerPeople: Person[];
  manufacturer: Company;
  manufacturerPeople: Person[];
  stages: StageEvent[];
  notes: Note[];
};

/** One order with everything its page shows. Shows "not found" for an unknown id. */
export async function getOrder(id: string): Promise<OrderDetail> {
  await requireOwner();
  if (!isUuid(id)) notFound();
  const db = opsDb();
  const order = await read<OrderRow | null>("the order", db.from("orders").select(ORDER_COLUMNS).eq("id", id).maybeSingle());
  if (!order) notFound();

  const [rfq, quotes, companies, people, stages, notes] = await Promise.all([
    read<RfqRow>("the quote request", db.from("rfqs").select("*").eq("id", order.rfq_id).single()),
    read<Quote[]>("the quotes", db.from("quotes").select(QUOTE_COLUMNS).eq("rfq_id", order.rfq_id)),
    read<Company[]>(
      "the companies",
      db.from("companies").select(COMPANY_COLUMNS).in("id", [order.buyer_company_id, order.manufacturer_company_id]),
    ),
    read<Person[]>(
      "the contacts",
      db
        .from("people")
        .select("id, company_id, name, email, phone")
        .in("company_id", [order.buyer_company_id, order.manufacturer_company_id])
        .order("name"),
    ),
    read<StageEvent[]>(
      "the stage history",
      db.from("order_stages").select("id, stage, note, created_at").eq("order_id", id).order("created_at"),
    ),
    read<Note[]>(
      "the notes",
      db.from("notes").select("id, body, created_at").eq("order_id", id).order("created_at", { ascending: false }),
    ),
  ]);
  const buyerQuote = quotes.find((q) => q.id === order.buyer_quote_id);
  const manufacturerQuote = quotes.find((q) => q.id === buyerQuote?.based_on_quote_id);
  const buyer = companies.find((c) => c.id === order.buyer_company_id);
  const manufacturer = companies.find((c) => c.id === order.manufacturer_company_id);
  // The database rules make these impossible; this only guards against a half-read.
  if (!buyerQuote || !manufacturerQuote || !buyer || !manufacturer) throw new Error("This order's details are incomplete.");
  return {
    order,
    rfq,
    buyerQuote,
    manufacturerQuote,
    buyer,
    buyerPeople: people.filter((p) => p.company_id === buyer.id),
    manufacturer,
    manufacturerPeople: people.filter((p) => p.company_id === manufacturer.id),
    stages,
    notes,
  };
}

// --- Companies and their accounts (phase 3) ---------------------------------------

export type CompanyListRow = Company & { people: number; accountsOn: number; orders: number };

/** One page of companies, by name, optionally only buyers or only manufacturers. */
export async function listCompanies(
  kind: "buyer" | "manufacturer" | null,
  page: number,
): Promise<{ rows: CompanyListRow[]; total: number }> {
  await requireOwner();
  const db = opsDb();
  const { from, to } = pageRange(page);
  let query = db.from("companies").select(COMPANY_COLUMNS, { count: "exact" }).order("name").range(from, to);
  if (kind) query = query.eq("kind", kind);
  const { data, count, error } = await query;
  if (error && error.code !== "PGRST103") throw new Error(`Could not load the companies: ${error.message}`);
  const companies = (data ?? []) as Company[];
  if (companies.length === 0) return { rows: [], total: count ?? 0 };

  const ids = companies.map((c) => c.id);
  const [people, buying, making] = await Promise.all([
    read<{ company_id: string; access: string }[]>("the contacts", db.from("people").select("company_id, access").in("company_id", ids)),
    read<{ buyer_company_id: string }[]>("the orders", db.from("orders").select("buyer_company_id").in("buyer_company_id", ids)),
    read<{ manufacturer_company_id: string }[]>(
      "the orders",
      db.from("orders").select("manufacturer_company_id").in("manufacturer_company_id", ids),
    ),
  ]);
  return {
    rows: companies.map((c) => ({
      ...c,
      people: people.filter((p) => p.company_id === c.id).length,
      accountsOn: people.filter((p) => p.company_id === c.id && p.access === "on").length,
      orders:
        buying.filter((o) => o.buyer_company_id === c.id).length +
        making.filter((o) => o.manufacturer_company_id === c.id).length,
    })),
    total: count ?? 0,
  };
}

export type PersonWithAccount = Person & {
  access: "none" | "on" | "off";
  invited_at: string | null;
  last_sign_in_at: string | null;
};

export type CompanyDetail = {
  company: Company;
  people: PersonWithAccount[];
  orders: Pick<OrderRow, "id" | "reference" | "stage" | "created_at">[];
  application: { id: string; reference: string } | null;
};

/** One company with its people, their accounts and its orders. Shows "not found" for an unknown id. */
export async function getCompany(id: string): Promise<CompanyDetail> {
  await requireOwner();
  if (!isUuid(id)) notFound();
  const db = opsDb();
  const company = await read<Company | null>("the company", db.from("companies").select(COMPANY_COLUMNS).eq("id", id).maybeSingle());
  if (!company) notFound();
  const column = company.kind === "buyer" ? "buyer_company_id" : "manufacturer_company_id";
  const [people, orders, application] = await Promise.all([
    read<PersonWithAccount[]>(
      "the contacts",
      db
        .from("people")
        .select("id, company_id, name, email, phone, access, invited_at, last_sign_in_at")
        .eq("company_id", id)
        .order("name"),
    ),
    read<CompanyDetail["orders"]>(
      "the orders",
      db.from("orders").select("id, reference, stage, created_at").eq(column, id).order("created_at", { ascending: false }),
    ),
    company.manufacturer_application_id
      ? read<{ id: string; reference: string } | null>(
          "the application",
          db.from("manufacturer_applications").select("id, reference").eq("id", company.manufacturer_application_id).maybeSingle(),
        )
      : Promise.resolve(null),
  ]);
  return { company, people, orders, application };
}
