import { PageIntro } from "./page-intro";

// The facts the about, privacy, terms, refunds and contact pages rely on.
// Anything still set to null shows as a visible TODO box on the site, so a
// missing fact is never filled in with a guess. Fill these in, then delete the
// matching TODO text in the pages.
export const business = {
  /** The operator's name exactly as on the PAN given to the payment gateway. */
  operatorName: null as string | null,
  /** The full business address, if the owner wants it public. */
  address: null as string | null,
  /** Shown only if set, so the site never lists a made-up address. */
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || null,
  phone: null as string | null,
};

export const LAST_UPDATED = "2 January 2027";

/** A fact that still has to come from the owner. Shown plainly so nobody misses it. */
export function Todo({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-[2px] bg-lime px-1.5 py-0.5 font-medium text-charcoal">
      TODO: {children}
    </span>
  );
}

/** The operator's name, or a TODO if it hasn't been given yet. */
export function OperatorName() {
  return business.operatorName ? <>{business.operatorName}</> : <Todo>operator&rsquo;s name as on PAN</Todo>;
}

export function ContactEmail() {
  if (!business.email) return <Todo>contact email</Todo>;
  return (
    <a href={`mailto:${business.email}`} className="text-charcoal underline underline-offset-4">
      {business.email}
    </a>
  );
}

/** The frame of a policy page: the usual page intro, then readable sections. */
export function LegalPage({
  label,
  title,
  intro,
  children,
}: {
  label: string;
  title: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <PageIntro label={label} title={title}>
        {intro}
      </PageIntro>
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <div className="max-w-3xl space-y-10 leading-relaxed">{children}</div>
        <p className="mt-12 text-sm text-soft">Last updated {LAST_UPDATED}.</p>
      </div>
    </>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-hair pt-6">
      <h2 className="text-xl font-medium">{title}</h2>
      <div className="mt-3 space-y-3 text-soft [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-charcoal [&_ul]:space-y-2">
        {children}
      </div>
    </section>
  );
}
