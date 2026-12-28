import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { STAGES, formatRupees, labelFor, quoteState } from "@/lib/records";
import { DIMENSION_BASIS, FINISHES, MATERIALS, PACKAGING_TYPES, PRINT_COLOURS, UNITS } from "@/lib/schemas";
import { getManufacturerJob } from "@/lib/server/account";
import { StageTag, formatDate, formatDateTime } from "@/app/ops/shared";
import { Arrow } from "@/components/ui";

// One of a manufacturer's own jobs, read-only. getManufacturerJob checks the
// sign-in and that the job is this company's; any other id is "not found".
// It never shows who the buyer is, what the buyer pays, or any note.
export const instant = false;

export const metadata: Metadata = { title: "Your job" };

export default function JobPage(props: PageProps<"/account/job/[id]">) {
  return (
    <Suspense
      fallback={
        <p role="status" className="mx-auto w-full max-w-4xl text-soft">
          Loading your job…
        </p>
      }
    >
      <Job {...props} />
    </Suspense>
  );
}

const box = "mt-6 rounded-[3px] border border-hair bg-white p-5 sm:p-6";

async function Job({ params }: PageProps<"/account/job/[id]">) {
  const { id } = await params;
  const { job, spec, quote, stages } = await getManufacturerJob(id);
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

  return (
    <div className="mx-auto w-full max-w-4xl">
      <p className="text-sm">
        <Link href="/account" className="inline-flex items-center gap-2 font-medium text-soft underline-offset-4 hover:underline">
          <Arrow className="-rotate-[135deg]" />
          Your account
        </Link>
      </p>
      <p className="label mt-6">Job</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="display text-4xl">{job.reference}</h1>
        <StageTag stage={job.stage} />
      </div>
      <p className="mt-2 text-soft">Given to you by Unidulo on {formatDateTime(job.created_at)}.</p>

      <section aria-labelledby="stages" className={box}>
        <h2 id="stages" className="text-lg font-medium">
          Where this job is
        </h2>
        <ol className="mt-3 border-t border-hair">
          {[...stages].reverse().map((event, i) => (
            <li key={`${event.created_at}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-hair py-3 last:border-b-0">
              <span className="w-48 shrink-0 text-sm text-soft">{formatDateTime(event.created_at)}</span>
              <span>{labelFor(STAGES, event.stage)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-soft">Tell Unidulo when the job moves on, and Unidulo updates it here.</p>
      </section>

      <div className="grid items-start gap-x-6 md:grid-cols-2">
        <section aria-labelledby="pay" className={box}>
          <h2 id="pay" className="text-lg font-medium">
            Your price
          </h2>
          {quote ? (
            <dl className="mt-3 border-t border-hair text-sm">
              <Fact label="Unidulo pays you">
                <span className="font-medium tabular-nums">{formatRupees(quote.amount_paise)}</span>, for the whole quantity
              </Fact>
              <Fact label="Time to make">{quote.lead_time_days ? `${quote.lead_time_days} days` : "Not given"}</Fact>
              <Fact label="Your quote">{quoteState(quote.status, quote.valid_until)}</Fact>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-soft">Ask Unidulo for the price agreed for this job.</p>
          )}
        </section>

        <section aria-labelledby="what" className={box}>
          <h2 id="what" className="text-lg font-medium">
            What to make
          </h2>
          <dl className="mt-3 border-t border-hair text-sm">
            <Fact label="Packaging">{labelFor(PACKAGING_TYPES, spec.packaging_type)}</Fact>
            <Fact label="Size">
              {spec.length} × {spec.width} × {spec.height} {labelFor(UNITS, spec.unit)}
            </Fact>
            <Fact label="Sizes are for the">{labelFor(DIMENSION_BASIS, spec.dimension_basis)}</Fact>
            <Fact label="Material">{labelFor(MATERIALS, spec.material)}</Fact>
            <Fact label="Printing">{labelFor(PRINT_COLOURS, spec.print_colours)}</Fact>
            <Fact label="Finishing">{spec.finishing.map((f) => labelFor(FINISHES, f)).join(", ") || "None"}</Fact>
            <Fact label="Quantity">{spec.quantity.toLocaleString("en-IN")} pieces</Fact>
            <Fact label="Delivery to">
              {spec.delivery_city}, {spec.delivery_state}
            </Fact>
            <Fact label="Needed by">{spec.required_by ? formatDate(spec.required_by) : "No fixed date"}</Fact>
          </dl>
        </section>
      </div>

      <p className="mt-8 text-sm text-soft">
        Artwork, delivery details or a question about this job? Ask Unidulo
        {contact ? (
          <>
            {" "}
            at{" "}
            <a href={`mailto:${contact}`} className="font-medium text-charcoal underline underline-offset-4">
              {contact}
            </a>
          </>
        ) : null}
        , and mention {job.reference}.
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
