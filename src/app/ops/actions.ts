"use server";

// Server Actions for the owner's console. The browser can call any of these
// directly, so each one checks the owner first and trusts nothing it is sent.
import { redirect } from "next/navigation";
import {
  KINDS,
  isKind,
  isStatus,
  isUuid,
  nextActionSchema,
  noteSchema,
  parseRupees,
  quoteSchema,
  stageChangeSchema,
  type Kind,
  type ManufacturerRow,
  type RfqRow,
} from "@/lib/records";
import { LOGIN_PATH, opsDb, requireOwner, signInOwner, signOutOwner } from "@/lib/server/ops";
import { invitePerson, turnOffAccess } from "@/lib/server/account";
import { notifyOwner } from "@/lib/server/submit";

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function signIn(form: FormData): Promise<void> {
  const ok = await signInOwner(field(form, "email").trim(), field(form, "password"));
  redirect(ok ? "/ops" : `${LOGIN_PATH}?error=1`);
}

export async function signOut(): Promise<void> {
  await signOutOwner();
  redirect(`${LOGIN_PATH}?signedout=1`);
}

/** Which record a form is about. Sends a tampered form back to the overview. */
function target(form: FormData): { kind: Kind; id: string; back: (note: string) => never } {
  const kind = field(form, "kind");
  const id = field(form, "id");
  if (!isKind(kind) || !isUuid(id)) redirect("/ops");
  return { kind, id, back: (note) => redirect(`/ops/${kind}/${id}?${note}`) };
}

// Next actions and notes also work on orders, which live in their own table.
const TABLES = {
  rfq: { table: KINDS.rfq.table, noteColumn: KINDS.rfq.noteColumn },
  manufacturer: { table: KINDS.manufacturer.table, noteColumn: KINDS.manufacturer.noteColumn },
  order: { table: "orders", noteColumn: "order_id" },
} as const;

/** Like target(), but an order is allowed too. */
function anyTarget(form: FormData): { kind: keyof typeof TABLES; id: string; back: (note: string) => never } {
  const kind = field(form, "kind");
  const id = field(form, "id");
  if ((kind !== "order" && !isKind(kind)) || !isUuid(id)) redirect("/ops");
  return { kind, id, back: (note) => redirect(`/ops/${kind}/${id}?${note}`) };
}

export async function updateStatus(form: FormData): Promise<void> {
  await requireOwner();
  const { kind, id, back } = target(form);
  const status = field(form, "status");
  if (!isStatus(kind, status)) return back("error=status");

  // Asking for the row back tells us whether a record with this id really existed.
  const { data, error } = await opsDb().from(KINDS[kind].table).update({ status }).eq("id", id).select("id");
  if (error || data.length === 0) {
    console.error(`Status change failed on ${kind} ${id}`, error?.message ?? "no such record");
    return back("error=save");
  }
  return back("saved=status");
}

export async function updateNextAction(form: FormData): Promise<void> {
  await requireOwner();
  const { kind, id, back } = anyTarget(form);
  const parsed = nextActionSchema.safeParse({
    nextAction: field(form, "next_action"),
    due: field(form, "next_action_due"),
  });
  if (!parsed.success) return back("error=next");

  const { data, error } = await opsDb()
    .from(TABLES[kind].table)
    .update({ next_action: parsed.data.nextAction, next_action_due: parsed.data.due || null })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) {
    console.error(`Next action change failed on ${kind} ${id}`, error?.message ?? "no such record");
    return back("error=save");
  }
  return back("saved=next");
}

export async function addNote(form: FormData): Promise<void> {
  await requireOwner();
  const { kind, id, back } = anyTarget(form);
  const parsed = noteSchema.safeParse(field(form, "body"));
  if (!parsed.success) return back("error=note");

  const { error } = await opsDb()
    .from("notes")
    .insert({ [TABLES[kind].noteColumn]: id, body: parsed.data });
  if (error) {
    console.error(`Note not saved on ${kind} ${id}`, error.message);
    return back("error=save");
  }
  return back("saved=note");
}

/** Sends the owner alert again for a record whose first alert never went out. */
export async function resendAlert(form: FormData): Promise<void> {
  await requireOwner();
  const { kind, id, back } = target(form);
  const db = opsDb();
  const { data, error } = await db.from(KINDS[kind].table).select("*").eq("id", id).maybeSingle();
  if (error || !data) return back("error=save");
  // Already sent (perhaps from another tab): don't send a second copy.
  if (data.notified_at) return back("saved=alert");

  const sent = await notifyOwner(db, kind, data as RfqRow | ManufacturerRow);
  return back(sent ? "saved=alert" : "error=alert");
}

// --- Companies, quotes and orders (phase 2) ------------------------------------------

/** The database's own refusals (raised in 0003_orders.sql) come back with code P0001. */
const refusedBecause = (error: { code?: string; message: string } | null, words: string) =>
  error?.code === "P0001" && error.message.includes(words);

/** Turns an approved manufacturer application into a manufacturer company. */
export async function addManufacturerCompany(form: FormData): Promise<void> {
  await requireOwner();
  const id = field(form, "id");
  if (!isUuid(id)) redirect("/ops");
  const back = (note: string) => redirect(`/ops/manufacturer/${id}?${note}`);

  const { error } = await opsDb().rpc("add_manufacturer_company", { application_id: id });
  if (refusedBecause(error, "Approve the application")) return back("error=approve");
  if (refusedBecause(error, "already in another company")) return back("error=email");
  if (error) {
    console.error(`Could not add manufacturer from application ${id}`, error.message);
    return back("error=save");
  }
  return back("saved=company");
}

/** Records a quote on a quote request: from a manufacturer, or Unidulo's price to the buyer. */
export async function addQuote(form: FormData): Promise<void> {
  await requireOwner();
  const rfqId = field(form, "rfq_id");
  const side = field(form, "side");
  if (!isUuid(rfqId) || (side !== "manufacturer" && side !== "buyer")) redirect("/ops");
  const back = (note: string) => redirect(`/ops/rfq/${rfqId}?${note}#quotes`);

  const parsed = quoteSchema.safeParse({
    amount: field(form, "amount"),
    leadTimeDays: field(form, "lead_time_days"),
    validUntil: field(form, "valid_until"),
    note: field(form, "note"),
  });
  // Who the manufacturer is, or which manufacturer quote this price is built on.
  const link = field(form, side === "manufacturer" ? "manufacturer_id" : "based_on_quote_id");
  if (!parsed.success || !isUuid(link)) return back(`error=${side}-quote`);

  const db = opsDb();
  // No new quotes once the order exists: its prices are settled.
  const { data: order } = await db.from("orders").select("id").eq("rfq_id", rfqId).maybeSingle();
  if (order) return back("error=has-order");

  const { error } = await db.from("quotes").insert({
    rfq_id: rfqId,
    side,
    ...(side === "manufacturer" ? { manufacturer_id: link } : { based_on_quote_id: link }),
    amount_paise: parseRupees(parsed.data.amount),
    lead_time_days: parsed.data.leadTimeDays ? Number(parsed.data.leadTimeDays) : null,
    valid_until: parsed.data.validUntil || null,
    note: parsed.data.note,
  });
  if (error) {
    // A wrong company or a quote from another request is stopped by the database's own rules.
    console.error(`Quote not saved on rfq ${rfqId}`, error.message);
    return back(`error=${side}-quote`);
  }
  return back("saved=quote");
}

/** Marks a buyer quote as accepted or declined by the buyer, or open again. */
export async function setQuoteStatus(form: FormData): Promise<void> {
  await requireOwner();
  const rfqId = field(form, "rfq_id");
  const quoteId = field(form, "quote_id");
  const status = field(form, "status");
  if (!isUuid(rfqId) || !isUuid(quoteId) || !["open", "accepted", "declined"].includes(status)) redirect("/ops");
  const back = (note: string) => redirect(`/ops/rfq/${rfqId}?${note}#quotes`);

  const db = opsDb();
  const { data: order } = await db.from("orders").select("id").eq("rfq_id", rfqId).maybeSingle();
  if (order) return back("error=has-order");

  const { data, error } = await db
    .from("quotes")
    .update({ status })
    .eq("id", quoteId)
    .eq("rfq_id", rfqId)
    .eq("side", "buyer")
    .select("id");
  // 23505: another quote on this request is already accepted (a database rule).
  if (error?.code === "23505") return back("error=one-accepted");
  if (error || data.length === 0) {
    console.error(`Quote status not saved on ${quoteId}`, error?.message ?? "no such quote");
    return back("error=save");
  }
  return back("saved=quote-status");
}

/** Makes the order for the accepted buyer quote, then opens it. */
export async function createOrder(form: FormData): Promise<void> {
  await requireOwner();
  const rfqId = field(form, "rfq_id");
  const quoteId = field(form, "quote_id");
  if (!isUuid(rfqId) || !isUuid(quoteId)) redirect("/ops");
  const back = (note: string) => redirect(`/ops/rfq/${rfqId}?${note}#quotes`);

  const { data, error } = await opsDb().rpc("create_order", { buyer_quote_id: quoteId });
  if (refusedBecause(error, "accepted before")) return back("error=accept-first");
  if (refusedBecause(error, "belongs to a manufacturer")) return back("error=buyer-email");
  if (error || typeof data !== "string") {
    console.error(`Order not created from quote ${quoteId}`, error?.message);
    return back("error=save");
  }
  redirect(`/ops/order/${data}?saved=created`);
}

/** Moves an order to a stage. The database adds it to the history and updates the order. */
export async function moveOrderStage(form: FormData): Promise<void> {
  await requireOwner();
  const id = field(form, "id");
  if (!isUuid(id)) redirect("/ops");
  const back = (note: string) => redirect(`/ops/order/${id}?${note}`);

  const parsed = stageChangeSchema.safeParse({ stage: field(form, "stage"), note: field(form, "note") });
  if (!parsed.success) return back("error=stage");

  const db = opsDb();
  const { data: order } = await db.from("orders").select("stage").eq("id", id).maybeSingle();
  if (!order) return back("error=save");
  if (order.stage === parsed.data.stage) return back("error=same-stage");

  const { error } = await db.from("order_stages").insert({ order_id: id, stage: parsed.data.stage, note: parsed.data.note });
  if (error) {
    console.error(`Stage not saved on order ${id}`, error.message);
    return back("error=save");
  }
  return back("saved=stage");
}

// --- Accounts for buyers and manufacturers (phase 3) ---------------------------

/** Which person on which company page a form is about. Sends a tampered form to the companies list. */
function personTarget(form: FormData): { person: string; back: (note: string) => never } {
  const company = field(form, "company_id");
  const person = field(form, "person_id");
  if (!isUuid(company) || !isUuid(person)) redirect("/ops/company");
  return { person, back: (note) => redirect(`/ops/company/${company}?${note}#people`) };
}

/** Lets a person sign in at /account and emails them to say so, or sends that email again. */
export async function invite(form: FormData): Promise<void> {
  await requireOwner();
  const { person, back } = personTarget(form);
  const result = await invitePerson(person);
  if (result === "invited" || result === "resent") return back(`saved=${result}`);
  return back(`error=${result}`);
}

/** Stops a person signing in and signs them out everywhere. */
export async function turnOff(form: FormData): Promise<void> {
  await requireOwner();
  const { person, back } = personTarget(form);
  return (await turnOffAccess(person)) ? back("saved=off") : back("error=off");
}
