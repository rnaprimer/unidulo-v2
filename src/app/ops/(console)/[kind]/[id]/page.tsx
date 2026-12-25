import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  KINDS,
  isKind,
  isOverdue,
  labelFor,
  type Kind,
  type ManufacturerRow,
  type RfqRow,
} from "@/lib/records";
import { DIMENSION_BASIS, FINISHES, MATERIALS, PACKAGING_TYPES, PRINT_COLOURS, UNITS } from "@/lib/schemas";
import { getRecord } from "@/lib/server/ops";
import { addNote, resendAlert, updateNextAction, updateStatus } from "../../../actions";
import { Arrow } from "@/components/ui";
import { Loading, OverdueTag, StatusTag, formatDate, formatDateTime, link, listHref, panel } from "../../../shared";
import { opsInput } from "../../../styles";
import { SubmitButton } from "../../../ui";
import { ManufacturerCompany, Quotes } from "./deals";

// One record: the original submission, then the things the owner can change.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function RecordPage(props: PageProps<"/ops/[kind]/[id]">) {
  return (
    <Suspense fallback={<Loading what="record" />}>
      <Detail {...props} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  status: "Status saved.",
  next: "Next action saved.",
  note: "Note added.",
  alert: "Alert email sent.",
  company: "Added to manufacturers.",
  quote: "Quote saved.",
  "quote-status": "Quote updated.",
};
const FAILED: Record<string, string> = {
  status: "That status isn't one of the allowed values. Nothing was changed.",
  next: "The next action must be under 200 characters with a valid date. Nothing was changed.",
  note: "A note needs some text, up to 4000 characters. Nothing was saved.",
  alert: "The alert email couldn't be sent. The record still shows it as not sent, so you can try again.",
  save: "That couldn't be saved. Try again.",
  approve: "Approve the application first, then add it as a manufacturer.",
  email: "Someone with this application's email is already in another company, so it wasn't added.",
  "manufacturer-quote":
    "Choose a manufacturer and enter an amount in rupees. Days to make is 1 to 365, and the note is under 1000 characters. Nothing was saved.",
  "buyer-quote":
    "Choose the manufacturer quote it's built on and enter an amount in rupees. Days to make is 1 to 365, and the note is under 1000 characters. Nothing was saved.",
  "has-order": "This request already has an order, so its quotes can't change.",
  "one-accepted": "Another quote to this buyer is already accepted. Reopen that one first.",
  "accept-first": "Mark the buyer's quote as accepted before making the order.",
  "buyer-email":
    "This request's email belongs to a manufacturer company, so no order was made. Check the email on the request.",
};

// These messages are about the quotes, so they show inside the quotes box, which is where the page opens.
const QUOTE_MESSAGES = ["quote", "quote-status", "manufacturer-quote", "buyer-quote", "has-order", "one-accepted", "accept-first", "buyer-email"];

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const section = `${panel} mt-6 p-5 sm:p-6`;
const sectionTitle = "text-lg font-medium";

async function Detail({ params, searchParams }: PageProps<"/ops/[kind]/[id]">) {
  const [{ kind, id }, query] = await Promise.all([params, searchParams]);
  if (!isKind(kind)) notFound();

  // getRecord checks the owner before it reads anything.
  const { row, notes } = await getRecord(kind, id);
  const savedKey = one(query.saved) ?? "";
  const failedKey = one(query.error) ?? "";
  const saved = SAVED[savedKey];
  const failed = FAILED[failedKey];
  const aboutQuotes = QUOTE_MESSAGES.includes(failed ? failedKey : savedKey);
  const message = failed ? (
    <p role="alert" className="mt-4 rounded-[3px] border border-error bg-white px-4 py-3 font-medium text-error">
      {failed}
    </p>
  ) : saved ? (
    <p role="status" className="mt-4 rounded-[3px] bg-sage px-4 py-3 font-medium">
      {saved}
    </p>
  ) : null;
  const overdue = isOverdue(kind, row.status, row.next_action_due);
  const hidden = (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={row.id} />
    </>
  );

  return (
    <>
      <p className="text-sm">
        <Link href={listHref(kind)} className={`inline-flex items-center gap-2 text-soft ${link}`}>
          <Arrow className="-rotate-[135deg]" />
          {KINDS[kind].label}
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="display text-3xl">{row.reference}</h1>
        <StatusTag status={row.status} />
        {overdue && <OverdueTag />}
      </div>
      <p className="mt-1 text-sm text-soft">
        {KINDS[kind].singular}, received {formatDateTime(row.created_at)}. Last changed{" "}
        {formatDateTime(row.updated_at)}.
      </p>

      {!aboutQuotes && message}

      {/* Left: what was sent and the notes. Right: what the owner can change. */}
      <div className="grid items-start gap-x-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <section className={section} aria-labelledby="submission">
            <h2 id="submission" className={sectionTitle}>
              Original submission
            </h2>
            <p className="mt-1 text-sm text-soft">Exactly as it was sent. This part can&rsquo;t be edited.</p>
            <dl className="mt-3 border-t border-hair">
              {submission(kind, row).map(([label, value]) => (
                <div key={label} className="grid gap-x-6 border-b border-hair py-2 sm:grid-cols-[11rem_1fr]">
                  <dt className="text-soft">{label}</dt>
                  <dd className="whitespace-pre-wrap break-words">{value || <span className="text-soft">Not given</span>}</dd>
                </div>
              ))}
            </dl>
          </section>
          {kind === "rfq" && <Quotes rfq={row as RfqRow} notice={aboutQuotes ? message : undefined} />}
          <section className={section} aria-labelledby="notes">
            <h2 id="notes" className={sectionTitle}>
              Notes
            </h2>
            <p className="mt-1 text-sm text-soft">
              Private to this console. Never shown on the website or put in an email.
            </p>
            <form action={addNote} className="mt-3 space-y-3">
              {hidden}
              <label htmlFor="note-body" className="text-sm font-medium">
                Add a note
              </label>
              <textarea id="note-body" name="body" rows={3} maxLength={4000} required className={opsInput} />
              <SubmitButton>Add note</SubmitButton>
            </form>
            {notes.length === 0 ? (
              <p className="mt-4 text-soft">No notes yet.</p>
            ) : (
              <ol className="mt-4 border-t border-hair">
                {notes.map((note) => (
                  <li key={note.id} className="border-b border-hair py-3">
                    <p className="text-sm text-soft">{formatDateTime(note.created_at)}</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{note.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <div>
          {kind === "manufacturer" && <ManufacturerCompany row={row as ManufacturerRow} />}
          <section className={section} aria-labelledby="status">
            <h2 id="status" className={sectionTitle}>
              Status
            </h2>
            <form action={updateStatus} className="mt-3 flex flex-wrap items-end gap-3">
              {hidden}
              <div className="min-w-40 flex-1">
                <label htmlFor="status-select" className="text-sm font-medium">
                  Change to
                </label>
                <select id="status-select" name="status" defaultValue={row.status} className={`${opsInput} mt-1`}>
                  {KINDS[kind].statuses.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <SubmitButton>Save status</SubmitButton>
            </form>
          </section>

          <section className={section} aria-labelledby="alert">
            <h2 id="alert" className={sectionTitle}>
              Alert email
            </h2>
            {row.notified_at ? (
              <p className="mt-3 text-soft">Sent to you on {formatDateTime(row.notified_at)}.</p>
            ) : (
              <form action={resendAlert} className="mt-3 space-y-3">
                {hidden}
                <p className="font-medium text-error">The alert email for this record did not go out.</p>
                <SubmitButton busy="Sending…">Resend alert email</SubmitButton>
              </form>
            )}
          </section>
          <section className={section} aria-labelledby="next">
            <h2 id="next" className={sectionTitle}>
              Next action
            </h2>
            <form action={updateNextAction} className="mt-3 grid gap-3">
              {hidden}
              <div>
                <label htmlFor="next-action" className="text-sm font-medium">
                  What needs doing
                </label>
                <input
                  id="next-action"
                  name="next_action"
                  type="text"
                  maxLength={200}
                  defaultValue={row.next_action}
                  className={`${opsInput} mt-1`}
                />
              </div>
              <div>
                <label htmlFor="next-due" className="text-sm font-medium">
                  Due date
                </label>
                <input
                  id="next-due"
                  name="next_action_due"
                  type="date"
                  defaultValue={row.next_action_due ?? ""}
                  className={`${opsInput} mt-1`}
                />
              </div>
              <SubmitButton>Save next action</SubmitButton>
            </form>
            <p className="mt-2 text-sm text-soft">Empty both boxes and save to clear it.</p>
          </section>
        </div>
      </div>
    </>
  );
}

/** Every field the person filled in, in the order the form asked for them. */
function submission(kind: Kind, row: RfqRow | ManufacturerRow): [string, React.ReactNode][] {
  const contact: [string, React.ReactNode][] = [
    ["Email", <a key="e" href={`mailto:${row.email}`} className="underline underline-offset-4">{row.email}</a>],
    ["Phone", <a key="p" href={`tel:${row.phone}`} className="underline underline-offset-4">{row.phone}</a>],
  ];
  if (kind === "rfq") {
    const r = row as RfqRow;
    return [
      ["Packaging", labelFor(PACKAGING_TYPES, r.packaging_type)],
      ["What goes inside", r.intended_use],
      ["Size", `${r.length} × ${r.width} × ${r.height} ${labelFor(UNITS, r.unit)}`],
      ["Sizes are for the", labelFor(DIMENSION_BASIS, r.dimension_basis)],
      ["Material", labelFor(MATERIALS, r.material)],
      ["Printing", labelFor(PRINT_COLOURS, r.print_colours)],
      ["Finishing", r.finishing.map((f) => labelFor(FINISHES, f)).join(", ") || "None"],
      ["Quantity", r.quantity.toLocaleString("en-IN")],
      ["Deliver to", `${r.delivery_city}, ${r.delivery_state}`],
      ["Needed by", r.required_by ? formatDate(r.required_by) : "No fixed date"],
      ["Customer's notes", r.notes],
      ["Name", r.contact_name],
      ["Company", r.company],
      ...contact,
    ];
  }
  const m = row as ManufacturerRow;
  return [
    ["Company", m.company_name],
    ["Contact name", m.contact_name],
    ...contact,
    ["Factory location", `${m.city}, ${m.state}`],
    ["Makes", m.products.map((p) => labelFor(PACKAGING_TYPES, p)).join(", ")],
    ["Smallest order", m.minimum_order],
    ["Machines and capabilities", m.capabilities],
  ];
}
