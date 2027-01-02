import type { Metadata } from "next";
import { ContactEmail, LegalPage, OperatorName, Section, Todo } from "@/components/legal";

export const metadata: Metadata = {
  title: "Cancellation and refunds",
  description: "When a Unidulo order can be cancelled, what is refunded, and delivery times.",
};

export default function Refunds() {
  return (
    <LegalPage
      label="Refunds"
      title="Cancellation, refunds and delivery"
      intro={
        <>
          Every Unidulo order is custom packaging made to your specification, so what can be cancelled
          depends on how far the order has gone. Unidulo is operated by <OperatorName />.
        </>
      }
    >
      <Section title="Before you accept a quote">
        <p>A quote request does not commit you to anything, and no payment is taken. You can simply decline the quote or not reply.</p>
      </Section>

      <Section title="Cancelling an order">
        <p><Todo>until when an order can be cancelled, for example before sample approval or before production starts</Todo></p>
        <p>To cancel, email <ContactEmail /> with your order reference.</p>
      </Section>

      <Section title="Refunds">
        <p><Todo>what is refunded at each point, for example the full advance before production, minus sample costs</Todo></p>
        <p><Todo>how many days a refund takes, and that it goes back to the original payment method</Todo></p>
      </Section>

      <Section title="Problems with a delivered order">
        <p>If the goods do not match the accepted quotation or the approved sample, tell us with photos and your order reference. <Todo>how many days after delivery, and whether you replace, rework or refund</Todo></p>
      </Section>

      <Section title="Delivery">
        <p>We arrange transport to the address in your order and confirm when it arrives.</p>
        <p><Todo>the usual delivery time after sample approval</Todo></p>
        <p><Todo>the areas you deliver to</Todo></p>
      </Section>
    </LegalPage>
  );
}
