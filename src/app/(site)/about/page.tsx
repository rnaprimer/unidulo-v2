import type { Metadata } from "next";
import Link from "next/link";
import { ContactEmail, LegalPage, OperatorName, Section, Todo, business } from "@/components/legal";

export const metadata: Metadata = {
  title: "About",
  description: "What Unidulo does, where it is based and who operates it.",
};

export default function About() {
  return (
    <LegalPage
      label="About"
      title="About Unidulo"
      intro="Unidulo arranges custom packaging for businesses in India. You tell us what you need, we find a manufacturer that suits the job, and you deal with us from quote to delivery."
    >
      <Section title="What we do">
        <p>
          Today Unidulo offers one thing: custom paper and board packaging, such as shipping boxes,
          mailer boxes, cartons, rigid boxes, paper bags, sleeves and inserts, made to your size
          and printed with your branding.
        </p>
        <p>
          Every job is priced by quote. You send a request through the{" "}
          <Link href="/quote" className="text-charcoal underline underline-offset-4">quote form</Link>, a
          person reads it, and we send you one quotation. There is no online checkout: nothing is
          bought on this website.
        </p>
        <p>
          The packaging is made by partner manufacturers. Unidulo is the one you deal with, and the
          manufacturer is not told who you are. The steps are set out on{" "}
          <Link href="/how-it-works" className="text-charcoal underline underline-offset-4">How it works</Link>.
        </p>
      </Section>

      <Section title="Where we are">
        <p>Unidulo is based in Bhubaneswar, Odisha, India.</p>
        <p>
          Address: {business.address ?? <Todo>full business address, if you want it public</Todo>}
        </p>
      </Section>

      <Section title="Who operates Unidulo">
        <p>
          Unidulo is a brand. It is not yet an incorporated company. It is operated by{" "}
          <strong><OperatorName /></strong>.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Email <ContactEmail />. Phone {business.phone ?? <Todo>phone number</Todo>}. More ways to
          reach us are on the{" "}
          <Link href="/contact" className="text-charcoal underline underline-offset-4">contact page</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
