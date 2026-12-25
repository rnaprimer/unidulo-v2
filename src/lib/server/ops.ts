// Server-only code for the owner's console at /ops: who is allowed in, and the
// database reads the console pages need. Nothing here ever runs in the browser.
import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  KINDS,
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
  // purpose: a token that merely looks valid is not trusted.
  const { data, error } = await auth.getUser(token);
  if (error) {
    // 4xx means Supabase rejected the session (expired or signed out).
    if (error.status && error.status >= 400 && error.status < 500) redirect(`${LOGIN_PATH}?expired=1`);
    throw new Error("Could not check your sign-in with Supabase. Try again in a minute.");
  }
  // A real Supabase user who isn't the owner gets exactly what a stranger gets.
  if (!isOwner(data.user?.id, ownerId)) redirect(LOGIN_PATH);
}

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
  kind: Kind;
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

  const [rfqCounts, mfrCounts, last30, previous30, pipelineRows, rfqActions, mfrActions, rfqMissed, mfrMissed, recent] =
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
    actions: [...rfqActions.map(toItem("rfq")), ...mfrActions.map(toItem("manufacturer"))].sort(byDue).slice(0, 8),
    missedAlerts: [...rfqMissed.map(toItem("rfq")), ...mfrMissed.map(toItem("manufacturer"))],
    recentApplications: recent,
  };
}

/** The small numbers beside the sidebar links: records that still need the owner. */
export async function getNavCounts(): Promise<{ rfq: number; manufacturer: number }> {
  await requireOwner();
  const db = opsDb();
  const [rfq, manufacturer] = await Promise.all([
    db.from("rfqs").select("id", { count: "exact", head: true }).in("status", ["new", "reviewing"]),
    db.from("manufacturer_applications").select("id", { count: "exact", head: true }).in("status", ["applied", "reviewing"]),
  ]);
  if (rfq.error || manufacturer.error) throw new Error("Could not count open records.");
  return { rfq: rfq.count ?? 0, manufacturer: manufacturer.count ?? 0 };
}
