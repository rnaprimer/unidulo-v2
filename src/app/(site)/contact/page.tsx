import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { ContactEmail, OperatorName, Todo, business } from "@/components/legal";
import { Arrow } from "@/components/ui";

export const metadata: Metadata = { title: "Contact" };

export default function Contact() {
  return (
    <>
      <PageIntro label="Contact" title="Contact Unidulo">
        The quickest way to reach us is through the form that matches what you need. Every
        submission is read by a person.
      </PageIntro>
      <div className="mx-auto grid max-w-6xl gap-6 px-5 py-12 md:grid-cols-2 md:py-16">
        <Link href="/quote" className="rounded-[3px] border border-hair bg-white p-6 hover:border-charcoal sm:p-8">
          <h2 className="display text-2xl">I need packaging made</h2>
          <p className="mt-3 text-sm leading-relaxed text-soft">
            Send your size, material and quantity. We&rsquo;ll reply by email or phone.
          </p>
          <span className="mt-6 inline-flex items-center gap-2.5 text-sm font-medium">
            Request a quote
            <Arrow />
          </span>
        </Link>
        <Link href="/manufacturers" className="rounded-[3px] border border-hair bg-white p-6 hover:border-charcoal sm:p-8">
          <h2 className="display text-2xl">I run a packaging unit</h2>
          <p className="mt-3 text-sm leading-relaxed text-soft">
            Tell us what you make and your minimums, and we&rsquo;ll be in touch about suitable
            enquiries.
          </p>
          <span className="mt-6 inline-flex items-center gap-2.5 text-sm font-medium">
            Apply as a manufacturer
            <Arrow />
          </span>
        </Link>
        <dl className="border-t border-hair text-sm md:col-span-2">
          <div className="grid gap-x-6 border-b border-hair py-3 sm:grid-cols-[8rem_1fr]">
            <dt className="text-soft">Email</dt>
            <dd><ContactEmail /></dd>
          </div>
          <div className="grid gap-x-6 border-b border-hair py-3 sm:grid-cols-[8rem_1fr]">
            <dt className="text-soft">Phone</dt>
            <dd>{business.phone ?? <Todo>phone number</Todo>}</dd>
          </div>
          <div className="grid gap-x-6 border-b border-hair py-3 sm:grid-cols-[8rem_1fr]">
            <dt className="text-soft">Based in</dt>
            <dd>
              Bhubaneswar, Odisha, India
              {business.address ? <span className="block">{business.address}</span> : null}
            </dd>
          </div>
          <div className="grid gap-x-6 border-b border-hair py-3 sm:grid-cols-[8rem_1fr]">
            <dt className="text-soft">Operated by</dt>
            <dd><OperatorName /></dd>
          </div>
        </dl>
      </div>
    </>
  );
}
