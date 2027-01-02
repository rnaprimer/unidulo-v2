import type { Metadata } from "next";
import { ContactEmail, LegalPage, OperatorName, Section, Todo } from "@/components/legal";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Unidulo's forms collect, why, who it is shared with and how to ask for deletion.",
};

export default function Privacy() {
  return (
    <LegalPage
      label="Privacy"
      title="Privacy policy"
      intro={
        <>
          This page explains what we collect through this website, why, who it is shared with, how
          long it is kept and how to ask for it to be deleted. Unidulo is operated by <OperatorName />.
        </>
      }
    >
      <Section title="What we collect">
        <p><strong>Quote request form.</strong> The packaging you need (type, what goes inside, size, material, printing, finishing, quantity), the delivery city and state, the date you need it by, any notes you add, and your name, company, email and phone number.</p>
        <p><strong>Manufacturer form.</strong> Your company name, your name, email and phone number, your city and state, the products you make, your minimum order and anything you tell us about your capabilities.</p>
        <p><strong>Accounts.</strong> If we invite you to an account, we keep your name, email and company so you can sign in with a one-time link or code sent by email.</p>
        <p><strong>Technical details.</strong> To stop spam and repeated submissions we keep a scrambled (hashed) form of your IP address, not the address itself. A bot check from Cloudflare runs on the forms.</p>
        <p>We do not ask for payment details on this website, and we do not use advertising or analytics tracking.</p>
      </Section>

      <Section title="Why we collect it">
        <ul>
          <li>To read your request, prepare a quotation and contact you about it.</li>
          <li>To ask suitable manufacturers to price and make your packaging.</li>
          <li>To manage an order you place with us, from sample to delivery.</li>
          <li>For manufacturers: to decide whether to send you suitable enquiries.</li>
          <li>To keep the forms free of spam and abuse.</li>
        </ul>
      </Section>

      <Section title="Who it is shared with">
        <p><strong>Manufacturers.</strong> When we ask a manufacturer to price or make your packaging, we share the specification: type, size, material, printing, finishing, quantity, delivery city and state, and date. We do not share your name, company, email, phone, notes or what the packaging is for.</p>
        <p><strong>Services that run this website.</strong> These process data for us, only to provide their service:</p>
        <ul>
          <li>Supabase, which stores the database.</li>
          <li>Vercel, which hosts the website.</li>
          <li>Resend, which sends our emails, such as sign-in codes and our own alerts about new requests.</li>
          <li>Cloudflare Turnstile, which checks that a form is sent by a person and not a bot.</li>
        </ul>
        <p>Their servers may be outside India. <Todo>confirm the Supabase and Vercel regions if you want to state them</Todo></p>
        <p>We do not sell your data or share it for advertising.</p>
      </Section>

      <Section title="Cookies">
        <p>This website sets a cookie only when you sign in to an account, to keep you signed in. An account sign-in lasts up to 30 days. Cloudflare&rsquo;s bot check may use its own browser storage to do its job.</p>
      </Section>

      <Section title="How long we keep it">
        <p><Todo>how long you keep requests, applications and order records</Todo></p>
        <p>Nothing is deleted automatically at the moment. Records stay until you ask us to delete them or we remove them.</p>
      </Section>

      <Section title="Your choices and how to ask for deletion">
        <p>Email <ContactEmail /> to ask what we hold about you, to correct it, or to have it deleted. Tell us the email address you used and, if you have it, your reference number. <Todo>how many days you take to reply</Todo></p>
        <p>We may need to keep some records of orders that went ahead, where the law requires it.</p>
      </Section>
    </LegalPage>
  );
}
