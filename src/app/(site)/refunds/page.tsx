import type { Metadata } from "next";
import { ContactEmail, LegalPage, OperatorName, Section } from "@/components/legal";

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
        <p>A quote request does not commit you to anything, and no payment is taken. You can simply decline the quote or not reply. You pay only after you confirm your quote.</p>
      </Section>

      <Section title="Cancelling an order">
        <p>After you confirm and pay, the quote may be revised once the details are settled, for example after a sample. You can cancel your order at any time until the revised quote is finalised.</p>
        <p>To cancel, email <ContactEmail /> with your order reference.</p>
      </Section>

      <Section title="Refunds">
        <p>If you cancel before the revised quote is finalised, you get a full refund. Refunds are made within 4 to 5 business days.</p>
        <p>Once the revised quote is finalised, the order goes into production and can no longer be cancelled.</p>
      </Section>

      <Section title="Problems with a delivered order">
        <p>If the goods do not match the accepted quotation or the approved sample, tell us with photos and your order reference within 5 days of delivery. If we sent the wrong order, we replace it. If the work is not up to the approved specification, we have it reworked.</p>
      </Section>

      <Section title="Delivery">
        <p>We deliver across India. We arrange transport to the address in your order and confirm when it arrives.</p>
        <p>Delivery time depends on where you are. We tell you the expected time in your quote.</p>
      </Section>
    </LegalPage>
  );
}
