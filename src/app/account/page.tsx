import Link from "next/link";
import { Suspense } from "react";
import { BUYER_REQUEST_STATUS, COMPANY_KINDS, quoteState, formatRupees, labelFor } from "@/lib/records";
import { PACKAGING_TYPES, UNITS } from "@/lib/schemas";
import {
  getBuyerDashboard,
  getManufacturerDashboard,
  requireAccount,
  type BuyerOrderRow,
  type BuyerRequest,
  type JobSpec,
  type MakerJobRow,
  type MakerQuoteRow,
} from "@/lib/server/account";
import { StageTag, formatDate, formatDateTime } from "@/app/ops/shared";
import { signOut } from "./actions";
import { Submit } from "./sign-out";

// Reads the sign-in cookie, so it can't be built ahead of time.
export const instant = false;

// The signed-in home of an invited buyer or manufacturer. It shows who they are
// and which company they belong to. A buyer also sees their company's quote
// requests, Unidulo's quotes to them and their orders; a manufacturer sees their
// jobs and their quotes to Unidulo (both read-only). It never
// shows anything about any other company: a buyer never sees the manufacturer,
// and a manufacturer can't see who a buyer is.
export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto w-full max-w-4xl text-soft">
          Loading your account…
        </p>
      }
    >
      <Account />
    </Suspense>
  );
}

async function Account() {
  const person = await requireAccount();
  const { company } = person;
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="label">{COMPANY_KINDS[company.kind]} account</p>
          <h1 className="display mt-2 text-4xl">Hello, {person.name}</h1>
          <p className="mt-2 text-soft">You&rsquo;re signed in to Unidulo for {company.name}.</p>
        </div>
        <form action={signOut}>
          <Submit />
        </form>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="you" className="rounded-[3px] border border-hair bg-white p-5 sm:p-6">
          <h2 id="you" className="text-lg font-medium">
            Your details
          </h2>
          <dl className="mt-3 border-t border-hair text-sm">
            <Fact label="Name">{person.name}</Fact>
            <Fact label="Email">{person.email}</Fact>
            <Fact label="Phone">{person.phone}</Fact>
          </dl>
        </section>
        <section aria-labelledby="company" className="rounded-[3px] border border-hair bg-white p-5 sm:p-6">
          <h2 id="company" className="text-lg font-medium">
            Your company
          </h2>
          <dl className="mt-3 border-t border-hair text-sm">
            <Fact label="Name">{company.name}</Fact>
            <Fact label="Location">{[company.city, company.state].filter(Boolean).join(", ") || "Not given"}</Fact>
            <Fact label="With Unidulo as">{COMPANY_KINDS[company.kind]}</Fact>
          </dl>
        </section>
      </div>

      {company.kind === "buyer" ? (
        <Suspense
          fallback={
            <p role="status" className="mt-8 text-soft">
              Loading your orders and quotes…
            </p>
          }
        >
          <BuyerWork />
        </Suspense>
      ) : (
        <Suspense
          fallback={
            <p role="status" className="mt-8 text-soft">
              Loading your jobs and quotes…
            </p>
          }
        >
          <ManufacturerWork />
        </Suspense>
      )}

      <p className="mt-8 text-sm text-soft">
        Something wrong in your details? Tell Unidulo
        {contact ? (
          <>
            {" "}
            at{" "}
            <a href={`mailto:${contact}`} className="font-medium text-charcoal underline underline-offset-4">
              {contact}
            </a>
          </>
        ) : (
          " and we'll fix it"
        )}
        .
      </p>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-4 border-b border-hair py-2 sm:grid-cols-[9rem_1fr]">
      <dt className="text-soft">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

const box = "rounded-[3px] border border-hair bg-white";

/** A buyer's orders and quote requests. getBuyerDashboard checks the sign-in and reads only this company's records. */
async function BuyerWork() {
  const { requests, orders } = await getBuyerDashboard();
  return (
    <>
      <section aria-labelledby="orders" className="mt-10">
        <h2 id="orders" className="text-2xl font-medium">
          Your orders
        </h2>
        {orders.length === 0 ? (
          <p className="mt-3 text-soft">No orders yet. When you accept a quote, Unidulo makes the order and it shows here.</p>
        ) : (
          <ul className={`${box} mt-4`}>
            {orders.map((o) => (
              <OrderItem key={o.id} order={o} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="requests" className="mt-10">
        <h2 id="requests" className="text-2xl font-medium">
          Your quote requests
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm text-soft">
          To accept or decline a quote, reply to Unidulo by email or phone. Unidulo then records your answer here.
        </p>
        {requests.length === 0 ? (
          <p className="mt-3 text-soft">
            No quote requests yet.{" "}
            <Link href="/quote" className="font-medium text-charcoal underline underline-offset-4">
              Ask for a packaging quote
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-4 space-y-4">
            {requests.map((r) => (
              <RequestItem key={r.id} request={r} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function OrderItem({ order }: { order: BuyerOrderRow }) {
  return (
    <li className="border-b border-hair last:border-b-0">
      <Link
        href={`/account/order/${order.id}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-page focus-visible:bg-page"
      >
        <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
          <span className="block font-medium whitespace-nowrap">{order.reference}</span>
          <span className="block text-sm text-soft">
            {labelFor(PACKAGING_TYPES, order.packaging_type)} · {order.quantity.toLocaleString("en-IN")} pieces · ordered{" "}
            {formatDateTime(order.created_at)}
          </span>
        </span>
        <span className="tabular-nums">{formatRupees(order.amount_paise)}</span>
        <StageTag stage={order.stage} />
      </Link>
    </li>
  );
}

function RequestItem({ request: r }: { request: BuyerRequest }) {
  return (
    <li className={`${box} p-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-medium">{r.reference}</h3>
        <span className="text-sm">{r.orderId ? "Ordered" : (BUYER_REQUEST_STATUS[r.status] ?? r.status)}</span>
      </div>
      <p className="text-sm text-soft">
        {labelFor(PACKAGING_TYPES, r.packaging_type)} · {r.quantity.toLocaleString("en-IN")} pieces · sent{" "}
        {formatDateTime(r.created_at)}
      </p>
      {r.quotes.length === 0 ? (
        <p className="mt-3 border-t border-hair pt-3 text-sm text-soft">No quote yet. Unidulo will send you one.</p>
      ) : (
        <ul className="mt-3 border-t border-hair">
          {r.quotes.map((q) => (
            <li key={q.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-hair py-3 last:border-b-0 last:pb-0">
              <span className="font-medium tabular-nums">{formatRupees(q.amount_paise)}</span>
              <span className="order-last min-w-0 basis-full text-sm text-soft sm:order-none sm:basis-0 sm:flex-1">
                {[
                  "for the whole quantity",
                  q.lead_time_days ? `${q.lead_time_days} days to make` : null,
                  q.valid_until ? `valid until ${formatDate(q.valid_until)}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="ml-auto text-sm font-medium sm:ml-0">{quoteState(q.status, q.valid_until)}</span>
            </li>
          ))}
        </ul>
      )}
      {r.orderId && (
        <p className="mt-3 text-sm">
          <Link href={`/account/order/${r.orderId}`} className="font-medium underline underline-offset-4">
            See the order
          </Link>
        </p>
      )}
    </li>
  );
}

/** What to make, in one short line: "Mailer box · 800 pieces · 18 × 12 × 10 cm". */
const specLine = (spec: JobSpec | null) =>
  spec
    ? `${labelFor(PACKAGING_TYPES, spec.packaging_type)} · ${spec.quantity.toLocaleString("en-IN")} pieces · ${spec.length} × ${spec.width} × ${spec.height} ${labelFor(UNITS, spec.unit)}`
    : "";

/**
 * A manufacturer's jobs and quotes. getManufacturerDashboard checks the sign-in,
 * reads only this company's records, and never reads who the buyer is.
 */
async function ManufacturerWork() {
  const { jobs, quotes } = await getManufacturerDashboard();
  return (
    <>
      <section aria-labelledby="jobs" className="mt-10">
        <h2 id="jobs" className="text-2xl font-medium">
          Your jobs
        </h2>
        {jobs.length === 0 ? (
          <p className="mt-3 text-soft">No jobs yet. When Unidulo accepts one of your quotes and the order is made, it shows here.</p>
        ) : (
          <ul className={`${box} mt-4`}>
            {jobs.map((j) => (
              <JobItem key={j.id} job={j} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="quotes" className="mt-10">
        <h2 id="quotes" className="text-2xl font-medium">
          Your quotes to Unidulo
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm text-soft">
          The prices you have quoted Unidulo, as Unidulo recorded them. To change a quote, tell Unidulo by email or phone.
        </p>
        {quotes.length === 0 ? (
          <p className="mt-3 text-soft">No quotes yet.</p>
        ) : (
          <ul className={`${box} mt-4`}>
            {quotes.map((q) => (
              <MakerQuoteItem key={q.id} quote={q} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function JobItem({ job }: { job: MakerJobRow }) {
  return (
    <li className="border-b border-hair last:border-b-0">
      <Link
        href={`/account/job/${job.id}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-page focus-visible:bg-page"
      >
        <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
          <span className="block font-medium whitespace-nowrap">{job.reference}</span>
          <span className="block text-sm text-soft">
            {specLine(job.spec)} · from {formatDateTime(job.created_at)}
          </span>
        </span>
        {job.quote && <span className="tabular-nums">{formatRupees(job.quote.amount_paise)}</span>}
        <StageTag stage={job.stage} />
      </Link>
    </li>
  );
}

function MakerQuoteItem({ quote: q }: { quote: MakerQuoteRow }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-hair px-5 py-4 last:border-b-0">
      <span className="font-medium tabular-nums">{formatRupees(q.amount_paise)}</span>
      <span className="order-last min-w-0 basis-full text-sm text-soft sm:order-none sm:basis-0 sm:flex-1">
        {[
          specLine(q.spec),
          q.lead_time_days ? `${q.lead_time_days} days to make` : null,
          q.valid_until ? `valid until ${formatDate(q.valid_until)}` : null,
          `quoted ${formatDateTime(q.created_at)}`,
        ]
          .filter(Boolean)
          .join(" · ")}
        {q.jobId && (
          <>
            {" · "}
            <Link href={`/account/job/${q.jobId}`} className="font-medium text-charcoal underline underline-offset-4">
              See the job
            </Link>
          </>
        )}
      </span>
      <span className="ml-auto text-sm font-medium sm:ml-0">{quoteState(q.status, q.valid_until)}</span>
    </li>
  );
}
