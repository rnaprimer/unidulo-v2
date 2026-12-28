// Server-only code for buyer and manufacturer accounts at /account: inviting a
// person, emailing them a one-time sign-in link, and the sessions that follow.
// Nothing here ever runs in the browser.
//
// Who checks what:
//   Supabase Auth makes the one-time link and code, and checks them when used
//     (each works once and expires). There are no passwords and no sign-up.
//   This file then starts a session of our own: a random token in a cookie that
//     only /account receives, and its fingerprint in account_sessions. Every
//     /account page checks it against the database, so turning a person's
//     access off ends their session on their very next click.
//   The owner's console never accepts these sessions: it has its own cookie and
//     only lets in OWNER_USER_ID.
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import {
  inviteEmail,
  isSessionToken,
  isUuid,
  signInEmail,
  type Access,
  type Email,
} from "@/lib/records";
import { clientIp, database, hashIp, sendEmail } from "@/lib/server/submit";

const SESSION_COOKIE = "account_session";
const SESSION_DAYS = 30;
export const ACCOUNT_LOGIN = "/account/login";

// At most this many sign-in emails per hour for one email address, and for one
// internet address (an office may share one, so that limit is higher).
const MAX_PER_EMAIL_PER_HOUR = 3;
const MAX_PER_IP_PER_HOUR = 10;

const isProduction = process.env.NODE_ENV === "production";

/**
 * The address links in emails point to. Never taken from the request, because a
 * forged request could then make us email a real sign-in link that points to
 * someone else's site.
 */
export function siteUrl(): string {
  const fromEnv = process.env.SITE_URL?.replace(/\/+$/, "");
  if (fromEnv) return fromEnv;
  return isProduction ? "https://www.unidulo.com" : "http://localhost:3000";
}

function db() {
  const connection = database();
  if (!connection) throw new Error("The database is not configured on the server.");
  return connection;
}

/** A fresh Supabase Auth connection for one job, so no session is ever shared between visitors. */
function auth() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("The database is not configured on the server.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth;
}

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/**
 * Sends an email to a buyer or manufacturer. On a developer's machine nothing
 * is sent: the email is printed in the server log instead, so testing with
 * made-up addresses never emails anyone.
 */
async function deliver(to: string, email: Email): Promise<boolean> {
  if (!isProduction) {
    console.log(`\n[email not sent: development]\nTo: ${to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return true;
  }
  try {
    return await sendEmail(to, email.subject, email.text);
  } catch (error) {
    console.error("Email to a customer failed", error);
    return false;
  }
}

// --- The signed-in person ------------------------------------------------------------

export type AccountCompany = { id: string; kind: "buyer" | "manufacturer"; name: string; city: string; state: string };
export type AccountPerson = {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: AccountCompany;
};

type PersonWithAccess = Omit<AccountPerson, "company"> & {
  access: Access;
  user_id: string | null;
  company: AccountCompany | null;
};

const PERSON_COLUMNS = "id, name, email, phone, access, user_id, company:companies (id, kind, name, city, state)";

/** The person a session cookie belongs to, or null. Asked at most once per request. */
const currentAccount = cache(async (): Promise<AccountPerson | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!isSessionToken(token)) return null;

  const session = await db()
    .from("account_sessions")
    .select("person_id, expires_at")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  if (session.error) throw new Error(`Could not check your sign-in: ${session.error.message}`);
  if (!session.data || new Date(session.data.expires_at) <= new Date()) return null;

  const person = await db().from("people").select(PERSON_COLUMNS).eq("id", session.data.person_id).maybeSingle();
  if (person.error) throw new Error(`Could not load your account: ${person.error.message}`);
  const p = person.data as unknown as PersonWithAccess | null;
  // Access turned off (or the account removed) since this session began: treat it as signed out.
  if (!p || p.access !== "on" || !p.user_id || !p.company) return null;
  return { id: p.id, name: p.name, email: p.email, phone: p.phone, company: p.company };
});

/**
 * The gate. Every /account page and action calls this first. It returns the
 * signed-in person, or sends the visitor to the sign-in page.
 */
export async function requireAccount(): Promise<AccountPerson> {
  const person = await currentAccount();
  if (person) return person;
  const hadCookie = (await cookies()).has(SESSION_COOKIE);
  redirect(hadCookie ? `${ACCOUNT_LOGIN}?expired=1` : ACCOUNT_LOGIN);
}

/** Whether this visitor is already signed in. Used to skip the sign-in page. */
export async function isSignedIn(): Promise<boolean> {
  return (await currentAccount()) !== null;
}

// --- Signing in ----------------------------------------------------------------------

export type SignInRequest = { ok: true } | { ok: false; message: string };

/**
 * Emails a sign-in link and code to `email`, if it belongs to someone who may
 * sign in. The answer is the same either way, so this page can't be used to
 * find out who has an account.
 */
export async function requestSignIn(email: string): Promise<SignInRequest> {
  const connection = db();
  const emailHash = sha256(`email:${email}`);
  const ipHash = hashIp(await clientIp());
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // Tidy up: requests older than a day are no longer needed for the limits.
  await connection
    .from("sign_in_requests")
    .delete()
    .lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

  const [byEmail, byIp] = await Promise.all([
    connection.from("sign_in_requests").select("id", { count: "exact", head: true }).eq("email_hash", emailHash).gte("created_at", hourAgo),
    connection.from("sign_in_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", hourAgo),
  ]);
  if (byEmail.error || byIp.error) {
    console.error("Sign-in rate-limit check failed", byEmail.error?.message ?? byIp.error?.message);
    return { ok: false, message: "We couldn't send a sign-in email just now. Try again in a minute." };
  }
  if ((byEmail.count ?? 0) >= MAX_PER_EMAIL_PER_HOUR || (byIp.count ?? 0) >= MAX_PER_IP_PER_HOUR) {
    return { ok: false, message: "Several sign-in emails have been asked for in the last hour. Wait a while, then try again." };
  }
  const logged = await connection.from("sign_in_requests").insert({ email_hash: emailHash, ip_hash: ipHash });
  if (logged.error) {
    console.error("Could not record a sign-in request", logged.error.message);
    return { ok: false, message: "We couldn't send a sign-in email just now. Try again in a minute." };
  }

  const found = await connection.from("people").select("name, access, user_id").ilike("email", escapeLike(email)).maybeSingle();
  if (found.error) {
    console.error("Sign-in lookup failed", found.error.message);
    return { ok: false, message: "We couldn't send a sign-in email just now. Try again in a minute." };
  }
  const person = found.data as { name: string; access: Access; user_id: string | null } | null;
  // Nobody with this email may sign in. Say the same thing as when the email is sent.
  if (!person || person.access !== "on" || !person.user_id) return { ok: true };

  // The link is made for the Supabase account linked to this person, by its own email.
  const admin = auth().admin;
  const user = await admin.getUserById(person.user_id);
  if (user.error || !user.data.user.email) {
    console.error("Sign-in: the linked account could not be read", user.error?.message);
    return { ok: true };
  }
  const link = await admin.generateLink({ type: "magiclink", email: user.data.user.email });
  if (link.error) {
    console.error("Sign-in: Supabase could not make a link", link.error.message);
    return { ok: false, message: "We couldn't send a sign-in email just now. Try again in a minute." };
  }
  const { hashed_token, email_otp } = link.data.properties;
  const sent = await deliver(
    user.data.user.email,
    signInEmail({
      name: person.name,
      link: `${siteUrl()}/account/verify?token=${encodeURIComponent(hashed_token)}`,
      code: email_otp,
    }),
  );
  if (!sent) return { ok: false, message: "We couldn't send a sign-in email just now. Try again in a minute." };
  return { ok: true };
}

/** Makes an email safe to use in a case-insensitive exact match. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Signs in with the link from the email. Returns false if it is expired, used or unknown. */
export async function signInWithLink(tokenHash: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(tokenHash)) return false;
  const { data, error } = await auth().verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error || !data.user) return false;
  return startSession(data.user.id, data.session?.access_token);
}

/** Signs in with the six-digit code from the email. */
export async function signInWithCode(email: string, code: string): Promise<boolean> {
  const { data, error } = await auth().verifyOtp({ email, token: code, type: "email" });
  if (error || !data.user) return false;
  return startSession(data.user.id, data.session?.access_token);
}

/** After Supabase has checked the link or code: start our own session, if this person may still sign in. */
async function startSession(userId: string, supabaseToken: string | undefined): Promise<boolean> {
  // Supabase also opened a session of its own. We don't use it, so end it.
  if (supabaseToken) await auth().admin.signOut(supabaseToken, "local").catch(() => {});
  // The owner's own account is never a buyer or manufacturer account.
  if (userId === process.env.OWNER_USER_ID) return false;

  const connection = db();
  const found = await connection.from("people").select("id, access").eq("user_id", userId).maybeSingle();
  if (found.error || !found.data || found.data.access !== "on") return false;

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await connection.from("account_sessions").delete().lt("expires_at", now.toISOString());
  const saved = await connection
    .from("account_sessions")
    .insert({ token_hash: sha256(token), person_id: found.data.id, expires_at: expires.toISOString() });
  if (saved.error) {
    console.error("Could not save a session", saved.error.message);
    return false;
  }
  await connection.from("people").update({ last_sign_in_at: now.toISOString() }).eq("id", found.data.id);

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/account",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return true;
}

/** Ends this browser's session and removes the cookie. */
export async function signOutAccount(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (isSessionToken(token)) await db().from("account_sessions").delete().eq("token_hash", sha256(token));
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/account", maxAge: 0 });
}

// --- The owner's side: invite and turn off ---------------------------------------------
// The callers (console server actions) must have passed requireOwner() first.

export type InviteResult = "invited" | "resent" | "not-sent" | "taken" | "missing" | "failed";

/**
 * Lets a person sign in and emails them to say so. Clicking it again for
 * someone who can already sign in just sends the email again.
 */
export async function invitePerson(personId: string): Promise<InviteResult> {
  if (!isUuid(personId)) return "missing";
  const connection = db();
  const found = await connection.from("people").select(PERSON_COLUMNS).eq("id", personId).maybeSingle();
  if (found.error) return "failed";
  const person = found.data as unknown as PersonWithAccess | null;
  if (!person || !person.company) return "missing";
  const wasOn = person.access === "on" && person.user_id !== null;

  let userId = person.user_id;
  let createdNow = false;
  if (!userId) {
    const created = await auth().admin.createUser({
      email: person.email,
      email_confirm: true,
      app_metadata: { unidulo_person_id: person.id },
    });
    if (created.error || !created.data.user) {
      // Two clicks at once: the other click may have just linked the account.
      const again = await connection.from("people").select("user_id").eq("id", personId).single();
      if (again.data?.user_id) {
        userId = again.data.user_id;
      } else {
        // Most likely the email already belongs to another Supabase account,
        // such as the owner's. It is never taken over.
        console.error("Invite: could not create the account", created.error?.message);
        return created.error?.code === "email_exists" ? "taken" : "failed";
      }
    } else {
      userId = created.data.user.id;
      createdNow = true;
    }
  }
  if (userId === process.env.OWNER_USER_ID) return "taken";

  const updated = await connection
    .from("people")
    .update({ user_id: userId, access: "on", ...(wasOn ? {} : { invited_at: new Date().toISOString() }) })
    .eq("id", personId)
    .select("id");
  if (updated.error || updated.data.length === 0) {
    console.error("Invite: could not save the account link", updated.error?.message);
    // Don't leave behind an account nobody is linked to: a later invite would trip over it.
    if (createdNow && userId) await auth().admin.deleteUser(userId).catch(() => {});
    return "failed";
  }

  const sent = await deliver(
    person.email,
    inviteEmail({ name: person.name, email: person.email, company: person.company.name, siteUrl: siteUrl() }),
  );
  if (!sent) return "not-sent";
  return wasOn ? "resent" : "invited";
}

/** Stops a person signing in and ends every session they have, at once. Nobody is emailed. */
export async function turnOffAccess(personId: string): Promise<boolean> {
  if (!isUuid(personId)) return false;
  const connection = db();
  const updated = await connection.from("people").update({ access: "off" }).eq("id", personId).neq("access", "none").select("id");
  if (updated.error || updated.data.length === 0) return false;
  const ended = await connection.from("account_sessions").delete().eq("person_id", personId);
  if (ended.error) {
    // Access is already off, and the gate checks it on every page, so these
    // sessions can't be used anyway; this is only tidying up.
    console.error("Turn off: sessions not deleted", ended.error.message);
  }
  return true;
}

// --- The buyer's own quote requests and orders (phase 4) ------------------------------
//
// What a buyer may see is decided here, by which columns are read. These reads
// never select the manufacturer, the manufacturer's price, the next action,
// console notes, or the notes typed with a stage or a quote. Every read is
// limited to the signed-in person's own company.

export type BuyerQuote = {
  id: string;
  rfq_id: string;
  amount_paise: number;
  lead_time_days: number | null;
  valid_until: string | null;
  status: "open" | "accepted" | "declined";
  created_at: string;
};
export type BuyerRequest = {
  id: string;
  reference: string;
  status: string;
  packaging_type: string;
  quantity: number;
  created_at: string;
  quotes: BuyerQuote[];
  orderId: string | null;
};
export type BuyerOrder = {
  id: string;
  reference: string;
  rfq_id: string;
  buyer_quote_id: string;
  stage: string;
  created_at: string;
};
export type BuyerOrderRow = BuyerOrder & { rfqReference: string; packaging_type: string; quantity: number; amount_paise: number };

// The buyer-safe columns of each table. Keep these lists short and explicit.
const BUYER_RFQ_LIST = "id, reference, status, packaging_type, quantity, created_at";
const BUYER_RFQ_DETAIL =
  "id, reference, packaging_type, intended_use, length, width, height, unit, dimension_basis, material, print_colours, finishing, quantity, delivery_city, delivery_state, required_by, created_at";
const BUYER_QUOTE = "id, rfq_id, amount_paise, lead_time_days, valid_until, status, created_at";
const BUYER_ORDER = "id, reference, rfq_id, buyer_quote_id, stage, created_at";

async function rows<T>(what: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
  return data as T;
}

/** The signed-in person, who must be at a buyer company. Anyone else is shown "not found". */
async function requireBuyer(): Promise<AccountPerson> {
  const person = await requireAccount();
  if (person.company.kind !== "buyer") notFound();
  return person;
}

/**
 * Everything on a buyer's account page: their company's quote requests (sent
 * from the email of anyone at the company, or made into one of its orders),
 * Unidulo's quotes to them, and their orders.
 */
export async function getBuyerDashboard(): Promise<{ person: AccountPerson; requests: BuyerRequest[]; orders: BuyerOrderRow[] }> {
  const person = await requireBuyer();
  const connection = db();
  const companyId = person.company.id;

  const [people, orders] = await Promise.all([
    rows<{ email: string }[]>("your company's contacts", connection.from("people").select("email").eq("company_id", companyId)),
    rows<BuyerOrder[]>(
      "your orders",
      connection.from("orders").select(BUYER_ORDER).eq("buyer_company_id", companyId).order("created_at", { ascending: false }),
    ),
  ]);

  // A request belongs to the company if one of its people sent it (emails are
  // compared ignoring capitals) or if it became one of the company's orders.
  const byEmail = await Promise.all(
    people.map((p) =>
      rows<Omit<BuyerRequest, "quotes" | "orderId">[]>(
        "your quote requests",
        connection.from("rfqs").select(BUYER_RFQ_LIST).ilike("email", escapeLike(p.email.trim())),
      ),
    ),
  );
  const orderRfqIds = orders.map((o) => o.rfq_id);
  const byOrder = orderRfqIds.length
    ? await rows<Omit<BuyerRequest, "quotes" | "orderId">[]>(
        "your quote requests",
        connection.from("rfqs").select(BUYER_RFQ_LIST).in("id", orderRfqIds),
      )
    : [];
  const requestMap = new Map([...byEmail.flat(), ...byOrder].map((r) => [r.id, r]));
  const requestIds = [...requestMap.keys()];

  const quotes = requestIds.length
    ? await rows<BuyerQuote[]>(
        "your quotes",
        connection.from("quotes").select(BUYER_QUOTE).eq("side", "buyer").in("rfq_id", requestIds).order("created_at"),
      )
    : [];

  const orderByRfq = new Map(orders.map((o) => [o.rfq_id, o.id]));
  const requests = [...requestMap.values()]
    .map((r) => ({ ...r, quotes: quotes.filter((q) => q.rfq_id === r.id), orderId: orderByRfq.get(r.id) ?? null }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const amount = new Map(quotes.map((q) => [q.id, q.amount_paise]));

  return {
    person,
    requests,
    orders: orders.map((o) => {
      const r = requestMap.get(o.rfq_id);
      return {
        ...o,
        rfqReference: r?.reference ?? "",
        packaging_type: r?.packaging_type ?? "",
        quantity: r?.quantity ?? 0,
        amount_paise: amount.get(o.buyer_quote_id) ?? 0,
      };
    }),
  };
}

export type BuyerOrderDetail = {
  order: BuyerOrder;
  rfq: {
    id: string;
    reference: string;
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
    created_at: string;
  };
  quote: BuyerQuote;
  stages: { stage: string; created_at: string }[];
};

/** One of the buyer's own orders. Any other id, including another company's order, is "not found". */
export async function getBuyerOrder(id: string): Promise<BuyerOrderDetail> {
  const person = await requireBuyer();
  if (!isUuid(id)) notFound();
  const connection = db();
  const order = await rows<BuyerOrder | null>(
    "the order",
    connection.from("orders").select(BUYER_ORDER).eq("id", id).eq("buyer_company_id", person.company.id).maybeSingle(),
  );
  if (!order) notFound();

  const [rfq, quote, stages] = await Promise.all([
    rows<BuyerOrderDetail["rfq"]>("the quote request", connection.from("rfqs").select(BUYER_RFQ_DETAIL).eq("id", order.rfq_id).single()),
    rows<BuyerQuote>(
      "the quote",
      connection.from("quotes").select(BUYER_QUOTE).eq("id", order.buyer_quote_id).eq("side", "buyer").single(),
    ),
    rows<{ stage: string; created_at: string }[]>(
      "the order's stages",
      connection.from("order_stages").select("stage, created_at").eq("order_id", order.id).order("created_at"),
    ),
  ]);
  return { order, rfq, quote, stages };
}

// --- The manufacturer's own jobs and quotes (phase 5) ---------------------------------
//
// A manufacturer never sees who the buyer is. These reads never select the
// buyer company, the buyer's quote or price, the request's reference number,
// contact details, or the words the buyer typed (intended use and notes), in
// case those name the buyer. Nor any note written in the console. Every read
// is limited to the signed-in person's own company.

/** What to make: only the fields the buyer picked from lists, plus numbers, dates and the delivery city. */
export type JobSpec = {
  id: string;
  packaging_type: string;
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
};
export type MakerQuote = {
  id: string;
  rfq_id: string;
  amount_paise: number;
  lead_time_days: number | null;
  valid_until: string | null;
  status: "open" | "accepted" | "declined";
  created_at: string;
};
export type MakerJob = { id: string; reference: string; rfq_id: string; stage: string; created_at: string };
export type MakerJobRow = MakerJob & { spec: JobSpec | null; quote: MakerQuote | null };
export type MakerQuoteRow = MakerQuote & { spec: JobSpec | null; jobId: string | null };

const MAKER_SPEC =
  "id, packaging_type, length, width, height, unit, dimension_basis, material, print_colours, finishing, quantity, delivery_city, delivery_state, required_by";
const MAKER_QUOTE = "id, rfq_id, amount_paise, lead_time_days, valid_until, status, created_at";
const MAKER_JOB = "id, reference, rfq_id, stage, created_at";

/** The signed-in person, who must be at a manufacturer company. Anyone else is shown "not found". */
async function requireManufacturer(): Promise<AccountPerson> {
  const person = await requireAccount();
  if (person.company.kind !== "manufacturer") notFound();
  return person;
}

/**
 * For each of the company's orders, the id of the manufacturer quote it was
 * made from. Read on the server only: the buyer's quote itself is never sent on.
 */
async function quoteIdsForJobs(orderIds: string[]): Promise<Map<string, string>> {
  if (orderIds.length === 0) return new Map();
  const orders = await rows<{ id: string; buyer_quote_id: string }[]>(
    "your jobs",
    db().from("orders").select("id, buyer_quote_id").in("id", orderIds),
  );
  if (orders.length === 0) return new Map();
  const buyerQuotes = await rows<{ id: string; based_on_quote_id: string }[]>(
    "your jobs",
    db().from("quotes").select("id, based_on_quote_id").in("id", orders.map((o) => o.buyer_quote_id)),
  );
  const basedOn = new Map(buyerQuotes.map((q) => [q.id, q.based_on_quote_id]));
  return new Map(orders.flatMap((o) => (basedOn.has(o.buyer_quote_id) ? [[o.id, basedOn.get(o.buyer_quote_id)!] as [string, string]] : [])));
}

/** Everything on a manufacturer's account page: the company's jobs and its quotes to Unidulo. */
export async function getManufacturerDashboard(): Promise<{ jobs: MakerJobRow[]; quotes: MakerQuoteRow[] }> {
  const person = await requireManufacturer();
  const connection = db();
  const companyId = person.company.id;

  const [jobs, quotes] = await Promise.all([
    rows<MakerJob[]>(
      "your jobs",
      connection.from("orders").select(MAKER_JOB).eq("manufacturer_company_id", companyId).order("created_at", { ascending: false }),
    ),
    rows<MakerQuote[]>(
      "your quotes",
      connection
        .from("quotes")
        .select(MAKER_QUOTE)
        .eq("side", "manufacturer")
        .eq("manufacturer_id", companyId)
        .order("created_at", { ascending: false }),
    ),
  ]);
  const rfqIds = [...new Set([...jobs.map((j) => j.rfq_id), ...quotes.map((q) => q.rfq_id)])];
  const [specs, quoteIdByJob] = await Promise.all([
    rfqIds.length
      ? rows<JobSpec[]>("what to make", connection.from("rfqs").select(MAKER_SPEC).in("id", rfqIds))
      : Promise.resolve([] as JobSpec[]),
    quoteIdsForJobs(jobs.map((j) => j.id)),
  ]);
  const spec = new Map(specs.map((s) => [s.id, s]));
  // Only this company's own quotes can be matched, so a job never shows anyone else's price.
  const ownQuote = new Map(quotes.map((q) => [q.id, q]));
  const jobByQuote = new Map([...quoteIdByJob].map(([jobId, quoteId]) => [quoteId, jobId]));

  return {
    jobs: jobs.map((j) => ({ ...j, spec: spec.get(j.rfq_id) ?? null, quote: ownQuote.get(quoteIdByJob.get(j.id) ?? "") ?? null })),
    quotes: quotes.map((q) => ({ ...q, spec: spec.get(q.rfq_id) ?? null, jobId: jobByQuote.get(q.id) ?? null })),
  };
}

export type MakerJobDetail = {
  job: MakerJob;
  spec: JobSpec;
  quote: MakerQuote | null;
  stages: { stage: string; created_at: string }[];
};

/** One of the manufacturer's own jobs. Any other id, including another company's order, is "not found". */
export async function getManufacturerJob(id: string): Promise<MakerJobDetail> {
  const person = await requireManufacturer();
  if (!isUuid(id)) notFound();
  const connection = db();
  const job = await rows<MakerJob | null>(
    "the job",
    connection.from("orders").select(MAKER_JOB).eq("id", id).eq("manufacturer_company_id", person.company.id).maybeSingle(),
  );
  if (!job) notFound();

  const quoteId = (await quoteIdsForJobs([job.id])).get(job.id);
  const [spec, quote, stages] = await Promise.all([
    rows<JobSpec>("what to make", connection.from("rfqs").select(MAKER_SPEC).eq("id", job.rfq_id).single()),
    quoteId
      ? rows<MakerQuote | null>(
          "your quote",
          connection
            .from("quotes")
            .select(MAKER_QUOTE)
            .eq("id", quoteId)
            .eq("side", "manufacturer")
            .eq("manufacturer_id", person.company.id)
            .maybeSingle(),
        )
      : Promise.resolve(null),
    rows<{ stage: string; created_at: string }[]>(
      "the job's stages",
      connection.from("order_stages").select("stage, created_at").eq("order_id", job.id).order("created_at"),
    ),
  ]);
  return { job, spec, quote, stages };
}
