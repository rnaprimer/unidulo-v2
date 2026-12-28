// The phase 2 parts of a record's page: quotes on a quote request, and turning
// an approved manufacturer application into a manufacturer company.
// Both read their own data; each read checks the owner first.
import Link from "next/link";
import { STAGES, formatRupees, isStage, margin, type ManufacturerRow, type RfqRow } from "@/lib/records";
import { getCompanyForApplication, getRfqDeals, type Quote } from "@/lib/server/ops";
import { addManufacturerCompany, addQuote, createOrder, setQuoteStatus } from "../../../actions";
import { StatusTag, formatDate, formatDateTime, link, panel } from "../../../shared";
import { opsInput } from "../../../styles";
import { SubmitButton } from "../../../ui";

const section = `${panel} mt-6 p-5 sm:p-6`;
const sectionTitle = "text-lg font-medium";
const subTitle = "mt-6 border-t border-hair pt-5 font-medium";
const fieldLabel = "text-sm font-medium";

/** Quotes on one quote request: from manufacturers, and Unidulo's price to the buyer. */
export async function Quotes({ rfq, notice }: { rfq: RfqRow; notice?: React.ReactNode }) {
  const { quotes, manufacturers, order } = await getRfqDeals(rfq.id);
  const fromManufacturers = quotes.filter((q) => q.side === "manufacturer");
  const toBuyer = quotes.filter((q) => q.side === "buyer");
  const nameOf = new Map(manufacturers.map((m) => [m.id, m.name]));
  const quoteById = new Map(quotes.map((q) => [q.id, q]));
  const describe = (q: Quote) => `${nameOf.get(q.manufacturer_id ?? "") ?? "Manufacturer"}, ${formatRupees(q.amount_paise)}`;
  const rfqField = <input type="hidden" name="rfq_id" value={rfq.id} />;

  return (
    <section id="quotes" className={`${section} scroll-mt-6`} aria-labelledby="quotes-title">
      <h2 id="quotes-title" className={sectionTitle}>
        Quotes
      </h2>
      <p className="mt-1 text-sm text-soft">
        Private to this console. Amounts are for all {rfq.quantity.toLocaleString("en-IN")} pieces. Write down
        whether GST is included in the note.
      </p>
      {notice}

      {order && (
        <p className="mt-4 rounded-[3px] bg-sage px-4 py-3">
          Order <strong className="font-medium">{order.reference}</strong> was made from this request. It is now at &ldquo;{isStage(order.stage) ? STAGES[order.stage] : order.stage}&rdquo;.{" "}
          <Link href={`/ops/order/${order.id}`} className={`underline ${link}`}>
            Open the order
          </Link>
          . Its quotes are settled and can&rsquo;t change.
        </p>
      )}

      <h3 className={subTitle}>From manufacturers</h3>
      <p className="mt-1 text-sm text-soft">What a manufacturer will charge Unidulo.</p>
      {fromManufacturers.length === 0 ? (
        <p className="mt-3 text-soft">None yet.</p>
      ) : (
        <ul className="mt-3 border-t border-hair">
          {fromManufacturers.map((q) => (
            <li key={q.id} className="border-b border-hair py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  <span className="font-medium">{nameOf.get(q.manufacturer_id ?? "")}</span>{" "}
                  <span className="tabular-nums">{formatRupees(q.amount_paise)}</span>
                </p>
                {q.status === "accepted" && <StatusTag status="accepted" />}
              </div>
              <QuoteFacts quote={q} />
            </li>
          ))}
        </ul>
      )}
      {!order &&
        (manufacturers.length === 0 ? (
          <p className="mt-3 text-sm text-soft">
            No manufacturers to choose from yet. Approve a manufacturer application, then add it from its page.
          </p>
        ) : (
          <form action={addQuote} className="mt-4 grid gap-3 rounded-[3px] bg-page p-4 sm:grid-cols-2">
            {rfqField}
            <input type="hidden" name="side" value="manufacturer" />
            <p className="font-medium sm:col-span-2">Record a manufacturer&rsquo;s quote</p>
            <div className="sm:col-span-2">
              <label htmlFor="mq-company" className={fieldLabel}>
                Manufacturer
              </label>
              <select id="mq-company" name="manufacturer_id" required className={`${opsInput} mt-1`} defaultValue="">
                <option value="" disabled>
                  Choose one
                </option>
                {manufacturers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.city ? ` (${m.city})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <AmountFields prefix="mq" />
            <div className="sm:col-span-2">
              <SubmitButton>Save manufacturer quote</SubmitButton>
            </div>
          </form>
        ))}

      <h3 className={subTitle}>To the buyer</h3>
      <p className="mt-1 text-sm text-soft">
        What Unidulo charges the buyer, built on one manufacturer quote. Mark it accepted when the buyer says yes.
      </p>
      {toBuyer.length === 0 ? (
        <p className="mt-3 text-soft">None yet.</p>
      ) : (
        <ul className="mt-3 border-t border-hair">
          {toBuyer.map((q) => {
            const base = quoteById.get(q.based_on_quote_id ?? "");
            const m = base ? margin(q.amount_paise, base.amount_paise) : null;
            return (
              <li key={q.id} className="border-b border-hair py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium tabular-nums">{formatRupees(q.amount_paise)}</p>
                  <StatusTag status={q.status} />
                </div>
                {base && m && (
                  <p className={`mt-1 text-sm ${m.paise < 0 ? "font-medium text-error" : "text-soft"}`}>
                    Built on {describe(base)}. Margin {formatRupees(Math.abs(m.paise))}
                    {m.paise < 0 ? " below cost" : ""} ({m.percent}%).
                  </p>
                )}
                <QuoteFacts quote={q} />
                {!order && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {q.status === "accepted" && (
                      <form action={createOrder}>
                        {rfqField}
                        <input type="hidden" name="quote_id" value={q.id} />
                        <SubmitButton busy="Making the order…">Make the order</SubmitButton>
                      </form>
                    )}
                    {(q.status === "open" ? (["accepted", "declined"] as const) : (["open"] as const)).map((status) => (
                      <form key={status} action={setQuoteStatus}>
                        {rfqField}
                        <input type="hidden" name="quote_id" value={q.id} />
                        <input type="hidden" name="status" value={status} />
                        <SubmitButton quiet>
                          {status === "accepted" ? "Buyer accepted" : status === "declined" ? "Buyer declined" : "Reopen"}
                        </SubmitButton>
                      </form>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!order &&
        (fromManufacturers.length === 0 ? (
          <p className="mt-3 text-sm text-soft">Record a manufacturer&rsquo;s quote first. The buyer&rsquo;s price is built on one.</p>
        ) : (
          <form action={addQuote} className="mt-4 grid gap-3 rounded-[3px] bg-page p-4 sm:grid-cols-2">
            {rfqField}
            <input type="hidden" name="side" value="buyer" />
            <p className="font-medium sm:col-span-2">Record a quote to the buyer</p>
            <div className="sm:col-span-2">
              <label htmlFor="bq-base" className={fieldLabel}>
                Built on
              </label>
              <select id="bq-base" name="based_on_quote_id" required className={`${opsInput} mt-1`} defaultValue="">
                <option value="" disabled>
                  Choose a manufacturer quote
                </option>
                {fromManufacturers.map((q) => (
                  <option key={q.id} value={q.id}>
                    {describe(q)}
                  </option>
                ))}
              </select>
            </div>
            <AmountFields prefix="bq" />
            <div className="sm:col-span-2">
              <SubmitButton>Save buyer quote</SubmitButton>
            </div>
          </form>
        ))}
    </section>
  );
}

/** Lead time, valid-until date, note and when a quote was recorded, on one or two lines. */
function QuoteFacts({ quote }: { quote: Quote }) {
  const facts = [
    quote.lead_time_days ? `${quote.lead_time_days} days to make` : null,
    quote.valid_until ? `valid until ${formatDate(quote.valid_until)}` : null,
    `recorded ${formatDateTime(quote.created_at)}`,
  ].filter(Boolean);
  return (
    <>
      <p className="mt-1 text-sm text-soft">{facts.join(" · ")}</p>
      {quote.note && <p className="mt-1 text-sm whitespace-pre-wrap break-words">{quote.note}</p>}
    </>
  );
}

/** The amount, lead time, valid-until and note boxes, shared by both quote forms. */
function AmountFields({ prefix }: { prefix: string }) {
  return (
    <>
      <div>
        <label htmlFor={`${prefix}-amount`} className={fieldLabel}>
          Total amount in rupees
        </label>
        <input
          id={`${prefix}-amount`}
          name="amount"
          type="text"
          inputMode="decimal"
          required
          placeholder="48,000"
          autoComplete="off"
          className={`${opsInput} mt-1`}
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-lead`} className={fieldLabel}>
          Days to make <span className="font-normal text-soft">(optional)</span>
        </label>
        <input
          id={`${prefix}-lead`}
          name="lead_time_days"
          type="number"
          min={1}
          max={365}
          className={`${opsInput} mt-1`}
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-valid`} className={fieldLabel}>
          Valid until <span className="font-normal text-soft">(optional)</span>
        </label>
        <input id={`${prefix}-valid`} name="valid_until" type="date" className={`${opsInput} mt-1`} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${prefix}-note`} className={fieldLabel}>
          Note <span className="font-normal text-soft">(optional, never shown to the buyer or manufacturer)</span>
        </label>
        <textarea id={`${prefix}-note`} name="note" rows={2} maxLength={1000} className={`${opsInput} mt-1`} />
      </div>
    </>
  );
}

/** On a manufacturer application: whether it has become a manufacturer company yet. */
export async function ManufacturerCompany({ row }: { row: ManufacturerRow }) {
  const company = await getCompanyForApplication(row.id);
  return (
    <section className={section} aria-labelledby="company">
      <h2 id="company" className={sectionTitle}>
        Manufacturer company
      </h2>
      {company ? (
        <p className="mt-3">
          Added to manufacturers on {formatDateTime(company.created_at)} as{" "}
          <Link href={`/ops/company/${company.id}`} className={`font-medium underline ${link}`}>
            {company.name}
          </Link>
          . You can now record its quotes on any quote request, and invite its people to sign in from the company page.
        </p>
      ) : row.status === "approved" ? (
        <form action={addManufacturerCompany} className="mt-3 space-y-3">
          <input type="hidden" name="id" value={row.id} />
          <p className="text-sm text-soft">
            Adds {row.company_name} and {row.contact_name} as a manufacturer you can record quotes from. Nobody is
            emailed and nobody gets a login.
          </p>
          <SubmitButton busy="Adding…">Add to manufacturers</SubmitButton>
        </form>
      ) : (
        <p className="mt-3 text-soft">Approve this application to add it as a manufacturer you can get quotes from.</p>
      )}
    </section>
  );
}
