import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { STAGES, buyerQuoteState, formatRupees, labelFor } from "@/lib/records";
import { DIMENSION_BASIS, FINISHES, MATERIALS, PACKAGING_TYPES, PRINT_COLOURS, UNITS } from "@/lib/schemas";
import { getBuyerOrder } from "@/lib/server/account";
import { StageTag, formatDate, formatDateTime } from "@/app/ops/shared";
import { Arrow } from "@/components/ui";

// One of a buyer's own orders, read-only. getBuyerOrder checks the sign-in and
// that the order belongs to the buyer's company; any other order is "not found".
// It never shows the manufacturer, what Unidulo pays them, or any note.
export const instant = false;

export const metadata: Metadata = { title: "Your order" };

export default function BuyerOrderPage(props: PageProps<"/account/order/[id]">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto w-full max-w-4xl text-soft">
          Loading your order…
        </p>
      }
    >
      <Order {...props} />
    </Suspense>
  );
}

const box = "mt-6 rounded-[3px] border border-hair bg-white p-5 sm:p-6";

async function Order({ params }: PageProps<"/account/order/[id]">) {
  const { id } = await params;
  const { order, rfq, quote, stages } = await getBuyerOrder(id);
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <p className="text-sm">
        <Link href="/account" className="inline-flex items-center gap-2 font-medium text-soft underline-offset-4 hover:underline">
          <Arrow className="-rotate-[135deg]" />
          Your account
        </Link>
      </p>
      <p className="label mt-6">Order</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="display text-4xl">{order.reference}</h1>
        <StageTag stage={order.stage} />
      </div>
      <p className="mt-2 text-soft">
        Ordered {formatDateTime(order.created_at)}, from your quote request {rfq.reference}.
      </p>

      <section aria-labelledby="stages" className={box}>
        <h2 id="stages" className="text-lg font-medium">
          Where your order is
        </h2>
        <ol className="mt-3 border-t border-hair">
          {[...stages].reverse().map((event, i) => (
            <li key={`${event.created_at}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-hair py-3 last:border-b-0">
              <span className="w-48 shrink-0 text-sm text-soft">{formatDateTime(event.created_at)}</span>
              <span>{labelFor(STAGES, event.stage)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-soft">Unidulo updates this as your order moves along.</p>
      </section>

      <div className="grid items-start gap-x-6 md:grid-cols-2">
        <section aria-labelledby="price" className={box}>
          <h2 id="price" className="text-lg font-medium">
            Price
          </h2>
          <dl className="mt-3 border-t border-hair text-sm">
            <Fact label="You pay">
              <span className="font-medium tabular-nums">{formatRupees(quote.amount_paise)}</span>, for the whole quantity
            </Fact>
            <Fact label="Time to make">{quote.lead_time_days ? `${quote.lead_time_days} days` : "Not given"}</Fact>
            <Fact label="Quote">{buyerQuoteState(quote.status, quote.valid_until)}</Fact>
          </dl>
        </section>

        <section aria-labelledby="what" className={box}>
          <h2 id="what" className="text-lg font-medium">
            What you ordered
          </h2>
          <dl className="mt-3 border-t border-hair text-sm">
            <Fact label="Packaging">{labelFor(PACKAGING_TYPES, rfq.packaging_type)}</Fact>
            <Fact label="Used for">{rfq.intended_use}</Fact>
            <Fact label="Size">
              {rfq.length} × {rfq.width} × {rfq.height} {labelFor(UNITS, rfq.unit)}
            </Fact>
            <Fact label="Sizes are for the">{labelFor(DIMENSION_BASIS, rfq.dimension_basis)}</Fact>
            <Fact label="Material">{labelFor(MATERIALS, rfq.material)}</Fact>
            <Fact label="Printing">{labelFor(PRINT_COLOURS, rfq.print_colours)}</Fact>
            <Fact label="Finishing">{rfq.finishing.map((f) => labelFor(FINISHES, f)).join(", ") || "None"}</Fact>
            <Fact label="Quantity">{rfq.quantity.toLocaleString("en-IN")} pieces</Fact>
            <Fact label="Deliver to">
              {rfq.delivery_city}, {rfq.delivery_state}
            </Fact>
            <Fact label="Needed by">{rfq.required_by ? formatDate(rfq.required_by) : "No fixed date"}</Fact>
          </dl>
        </section>
      </div>

      <p className="mt-8 text-sm text-soft">
        A question about this order? Tell Unidulo
        {contact ? (
          <>
            {" "}
            at{" "}
            <a href={`mailto:${contact}`} className="font-medium text-charcoal underline underline-offset-4">
              {contact}
            </a>
          </>
        ) : null}
        , and mention {order.reference}.
      </p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-4 border-b border-hair py-2 last:border-b-0 sm:grid-cols-[8rem_1fr]">
      <dt className="text-soft">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
