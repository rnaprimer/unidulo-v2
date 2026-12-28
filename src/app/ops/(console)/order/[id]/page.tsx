import Link from "next/link";
import { Suspense } from "react";
import { STAGES, formatRupees, isOrderOverdue, labelFor, margin } from "@/lib/records";
import { MATERIALS, PACKAGING_TYPES, PRINT_COLOURS, UNITS } from "@/lib/schemas";
import { getOrder, type Company, type Person } from "@/lib/server/ops";
import { addNote, moveOrderStage, updateNextAction } from "../../../actions";
import { Arrow } from "@/components/ui";
import { Loading, OverdueTag, StageTag, formatDate, formatDateTime, link, panel, recordHref } from "../../../shared";
import { opsInput } from "../../../styles";
import { SubmitButton } from "../../../ui";

// One order: what was ordered, who is involved, the money, the stage history and
// notes, and on the right what the owner can change.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function OrderPage(props: PageProps<"/ops/order/[id]">) {
  return (
    <Suspense fallback={<Loading what="order" />}>
      <Detail {...props} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  created: "Order made. It starts at “Confirmed”.",
  stage: "Stage saved.",
  next: "Next action saved.",
  note: "Note added.",
};
const FAILED: Record<string, string> = {
  stage: "Choose one of the stages, with a note under 500 characters. Nothing was changed.",
  "same-stage": "The order is already at that stage. Nothing was changed.",
  next: "The next action must be under 200 characters with a valid date. Nothing was changed.",
  note: "A note needs some text, up to 4000 characters. Nothing was saved.",
  save: "That couldn't be saved. Try again.",
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const section = `${panel} mt-6 p-5 sm:p-6`;
const sectionTitle = "text-lg font-medium";

async function Detail({ params, searchParams }: PageProps<"/ops/order/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // getOrder checks the owner before it reads anything.
  const d = await getOrder(id);
  const { order, rfq } = d;
  const saved = SAVED[one(query.saved) ?? ""];
  const failed = FAILED[one(query.error) ?? ""];
  const overdue = isOrderOverdue(order.stage, order.next_action_due);
  const m = margin(d.buyerQuote.amount_paise, d.manufacturerQuote.amount_paise);
  const hidden = (
    <>
      <input type="hidden" name="kind" value="order" />
      <input type="hidden" name="id" value={order.id} />
    </>
  );

  return (
    <>
      <p className="text-sm">
        <Link href="/ops/order" className={`inline-flex items-center gap-2 text-soft ${link}`}>
          <Arrow className="-rotate-[135deg]" />
          Orders
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="display text-3xl">{order.reference}</h1>
        <StageTag stage={order.stage} />
        {overdue && <OverdueTag />}
      </div>
      <p className="mt-1 text-sm text-soft">
        Order made {formatDateTime(order.created_at)} from quote request{" "}
        <Link href={recordHref("rfq", rfq.id)} className={`text-charcoal underline ${link}`}>
          {rfq.reference}
        </Link>
        . Last changed {formatDateTime(order.updated_at)}.
      </p>

      {failed && (
        <p role="alert" className="mt-4 rounded-[3px] border border-error bg-white px-4 py-3 font-medium text-error">
          {failed}
        </p>
      )}
      {saved && !failed && (
        <p role="status" className="mt-4 rounded-[3px] bg-sage px-4 py-3 font-medium">
          {saved}
        </p>
      )}

      <div className="grid items-start gap-x-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <section className={section} aria-labelledby="what">
            <h2 id="what" className={sectionTitle}>
              What was ordered
            </h2>
            <dl className="mt-3 border-t border-hair">
              {(
                [
                  ["Packaging", labelFor(PACKAGING_TYPES, rfq.packaging_type)],
                  ["Size", `${rfq.length} × ${rfq.width} × ${rfq.height} ${labelFor(UNITS, rfq.unit)}`],
                  ["Material", labelFor(MATERIALS, rfq.material)],
                  ["Printing", labelFor(PRINT_COLOURS, rfq.print_colours)],
                  ["Quantity", `${rfq.quantity.toLocaleString("en-IN")} pieces`],
                  ["Deliver to", `${rfq.delivery_city}, ${rfq.delivery_state}`],
                  ["Needed by", rfq.required_by ? formatDate(rfq.required_by) : "No fixed date"],
                ] as const
              ).map(([label, value]) => (
                <Fact key={label} label={label}>
                  {value}
                </Fact>
              ))}
            </dl>
            <p className="mt-3 text-sm text-soft">
              The full request, with the customer&rsquo;s notes, is on{" "}
              <Link href={recordHref("rfq", rfq.id)} className={`text-charcoal underline ${link}`}>
                {rfq.reference}
              </Link>
              .
            </p>
          </section>

          <section className={section} aria-labelledby="money">
            <h2 id="money" className={sectionTitle}>
              Money
            </h2>
            <dl className="mt-3 border-t border-hair">
              <Fact label="Buyer pays Unidulo">
                <span className="tabular-nums">{formatRupees(d.buyerQuote.amount_paise)}</span>
              </Fact>
              <Fact label="Unidulo pays the manufacturer">
                <span className="tabular-nums">{formatRupees(d.manufacturerQuote.amount_paise)}</span>
              </Fact>
              <Fact label="Margin">
                <span className={`tabular-nums ${m.paise < 0 ? "font-medium text-error" : ""}`}>
                  {m.paise < 0 ? "−" : ""}
                  {formatRupees(Math.abs(m.paise))} ({m.percent}%)
                </span>
              </Fact>
              {d.manufacturerQuote.lead_time_days && (
                <Fact label="Manufacturer needs">{d.manufacturerQuote.lead_time_days} days to make</Fact>
              )}
              {d.buyerQuote.lead_time_days && (
                <Fact label="Buyer was told">{d.buyerQuote.lead_time_days} days to make</Fact>
              )}
            </dl>
            <p className="mt-3 text-sm text-soft">From the two accepted quotes. Nothing here is charged or paid by the website.</p>
          </section>

          <section className={section} aria-labelledby="history">
            <h2 id="history" className={sectionTitle}>
              Stage history
            </h2>
            <ol className="mt-3 border-t border-hair">
              {[...d.stages].reverse().map((event) => (
                <li key={event.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 border-b border-hair py-3">
                  <span className="w-44 shrink-0 text-sm text-soft">{formatDateTime(event.created_at)}</span>
                  <span className="min-w-0 flex-1">
                    <StageTag stage={event.stage} />
                    {event.note && <span className="mt-1 block text-sm whitespace-pre-wrap break-words">{event.note}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className={section} aria-labelledby="notes">
            <h2 id="notes" className={sectionTitle}>
              Notes
            </h2>
            <p className="mt-1 text-sm text-soft">Private to this console. Never shown to the buyer or the manufacturer.</p>
            <form action={addNote} className="mt-3 space-y-3">
              {hidden}
              <label htmlFor="note-body" className="text-sm font-medium">
                Add a note
              </label>
              <textarea id="note-body" name="body" rows={3} maxLength={4000} required className={opsInput} />
              <SubmitButton>Add note</SubmitButton>
            </form>
            {d.notes.length === 0 ? (
              <p className="mt-4 text-soft">No notes yet.</p>
            ) : (
              <ol className="mt-4 border-t border-hair">
                {d.notes.map((note) => (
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
          <section className={section} aria-labelledby="stage">
            <h2 id="stage" className={sectionTitle}>
              Move to a stage
            </h2>
            <form action={moveOrderStage} className="mt-3 grid gap-3">
              <input type="hidden" name="id" value={order.id} />
              <div>
                <label htmlFor="stage-select" className="text-sm font-medium">
                  Stage
                </label>
                <select id="stage-select" name="stage" defaultValue={order.stage} className={`${opsInput} mt-1`}>
                  {Object.entries(STAGES).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="stage-note" className="text-sm font-medium">
                  Note <span className="font-normal text-soft">(optional)</span>
                </label>
                <input id="stage-note" name="note" type="text" maxLength={500} className={`${opsInput} mt-1`} />
              </div>
              <SubmitButton>Save stage</SubmitButton>
            </form>
            <p className="mt-2 text-sm text-soft">
              Every move is kept in the stage history. The buyer and the manufacturer see each stage and its date in their accounts, never the note.
            </p>
          </section>

          <CompanyBox title="Buyer" company={d.buyer} people={d.buyerPeople} />
          <CompanyBox title="Manufacturer" company={d.manufacturer} people={d.manufacturerPeople} />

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
                  defaultValue={order.next_action}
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
                  defaultValue={order.next_action_due ?? ""}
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

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-6 border-b border-hair py-2 sm:grid-cols-[13rem_1fr]">
      <dt className="text-soft">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

function CompanyBox({ title, company, people }: { title: string; company: Company; people: Person[] }) {
  return (
    <section className={section} aria-label={title}>
      <p className="label">{title}</p>
      <p className="mt-2 text-lg font-medium">
        <Link href={`/ops/company/${company.id}`} className={`underline ${link}`}>
          {company.name}
        </Link>
      </p>
      {(company.city || company.state) && (
        <p className="text-sm text-soft">{[company.city, company.state].filter(Boolean).join(", ")}</p>
      )}
      <ul className="mt-3 space-y-2 border-t border-hair pt-3 text-sm">
        {people.map((p) => (
          <li key={p.id}>
            <span className="font-medium">{p.name}</span>
            <br />
            <a href={`mailto:${p.email}`} className="underline underline-offset-4">
              {p.email}
            </a>{" "}
            ·{" "}
            <a href={`tel:${p.phone}`} className="underline underline-offset-4">
              {p.phone}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
