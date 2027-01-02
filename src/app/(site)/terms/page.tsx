import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalPage, OperatorName, Section, Todo } from "@/components/legal";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for quotes, orders, samples, payment and quality issues with Unidulo.",
};

const link = "text-charcoal underline underline-offset-4";

export default function Terms() {
  return (
    <LegalPage
      label="Terms"
      title="Terms of service"
      intro={
        <>
          These terms apply when you use this website or order packaging from Unidulo. Unidulo is a
          brand operated by <OperatorName />. It is not yet an incorporated company.
        </>
      }
    >
      <Section title="Quotes">
        <p>Sending a request through the quote form is free and does not commit you to an order.</p>
        <p>After reading your request we send you one quotation. It states the specification, the unit and total price, taxes, delivery, the timeline and the date until which the price is valid. After that date the quote expires and may change.</p>
        <p>A quote is based on the specification you gave. If the specification changes, for example the size, material, printing or quantity, the price may change and we send a new quote.</p>
      </Section>

      <Section title="Orders">
        <p>An order starts when you accept a quotation and we confirm it. The order follows the specification in the accepted quotation.</p>
        <p>The packaging is made by a partner manufacturer that we choose. Unidulo remains the party you deal with for the whole order.</p>
        <p>Cancellations are covered on the <Link href="/refunds" className={link}>cancellation and refunds page</Link>.</p>
      </Section>

      <Section title="Samples">
        <p>For printed or structural work, the manufacturer makes a sample for you to check before the full run. Production follows the version you approve, so please check the sample carefully.</p>
        <p><Todo>whether samples are charged, and whether that charge is adjusted against the order</Todo></p>
      </Section>

      <Section title="Payment">
        <p>Payment terms are stated in each quotation. There is no online checkout on this website.</p>
        <p><Todo>when customers pay, for example an advance on order and the balance before dispatch</Todo></p>
      </Section>

      <Section title="Artwork and content">
        <p>You are responsible for the artwork, logos and text you ask us to print, and for having the right to use them.</p>
      </Section>

      <Section title="Quality issues">
        <p>Before dispatch the goods are checked against the approved specification. If something you receive does not match the accepted quotation or the approved sample, tell us with photos and your order reference.</p>
        <p><Todo>how many days after delivery a customer can report a problem, and what you do about it (replace, rework, refund)</Todo></p>
        <p>Small differences in colour, cut and size are normal in printed packaging. <Todo>the tolerance you accept, if you want to state one</Todo></p>
      </Section>

      <Section title="Liability">
        <p><Todo>your limit of liability, for example no more than the amount paid for the order concerned. Have this wording checked before relying on it.</Todo></p>
      </Section>

      <Section title="Governing law">
        <p>These terms are governed by the laws of India.</p>
        <p><Todo>the city whose courts handle disputes, if you want to name one</Todo></p>
      </Section>

      <Section title="Contact">
        <p>Questions about these terms: email <ContactEmail />.</p>
      </Section>
    </LegalPage>
  );
}
