import { Suspense } from "react";
import { COMPANY_KINDS } from "@/lib/records";
import { requireAccount } from "@/lib/server/account";
import { signOut } from "./actions";
import { Submit } from "./sign-out";

// Reads the sign-in cookie, so it can't be built ahead of time.
export const instant = false;

// The signed-in home of an invited buyer or manufacturer. For now it shows who
// they are and which company they belong to. It never shows anything about any
// other company, so a manufacturer can't see who a buyer is.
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

      <section aria-labelledby="soon" className="mt-6 rounded-[3px] border border-dashed border-edge p-5 sm:p-6">
        <p className="label">Coming soon</p>
        <h2 id="soon" className="mt-2 text-lg font-medium">
          {company.kind === "buyer" ? "Your quotes and orders" : "Your jobs"}, here in your account
        </h2>
        <p className="mt-1 max-w-[65ch] text-sm text-soft">
          This isn&rsquo;t built yet. For now Unidulo keeps you updated by email and phone, as it does today.
        </p>
      </section>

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
