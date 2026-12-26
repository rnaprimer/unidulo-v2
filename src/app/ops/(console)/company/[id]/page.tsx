import Link from "next/link";
import { Suspense } from "react";
import { ACCESS, COMPANY_KINDS } from "@/lib/records";
import { getCompany, type PersonWithAccount } from "@/lib/server/ops";
import { invite, turnOff } from "../../../actions";
import { Arrow } from "@/components/ui";
import { Loading, StageTag, formatDateTime, link, panel, recordHref } from "../../../shared";
import { SubmitButton } from "../../../ui";

// One company: its details, its orders, and its people with their accounts.
// This is where the owner invites a person to sign in, or turns their access off.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function CompanyPage(props: PageProps<"/ops/company/[id]">) {
  return (
    <Suspense fallback={<Loading what="company" />}>
      <Detail {...props} />
    </Suspense>
  );
}

const SAVED: Record<string, string> = {
  invited: "Invited. They can now sign in, and an email telling them how is on its way.",
  resent: "The invitation email was sent again.",
  off: "Access turned off. They were signed out everywhere and can't sign in. Nobody was emailed.",
};
const FAILED: Record<string, string> = {
  taken:
    "That email already has an account here that isn't this person's (it may be your own). Nothing was changed.",
  "not-sent": "They can now sign in, but the email didn't go out. Use “Send the invite again”.",
  missing: "That person couldn't be found. Nothing was changed.",
  failed: "That couldn't be saved. Try again.",
  off: "Access couldn't be turned off. Try again.",
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
const section = `${panel} mt-6 p-5 sm:p-6`;
const sectionTitle = "text-lg font-medium";

async function Detail({ params, searchParams }: PageProps<"/ops/company/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // getCompany checks the owner before it reads anything.
  const { company, people, orders, application } = await getCompany(id);
  const saved = SAVED[one(query.saved) ?? ""];
  const failed = FAILED[one(query.error) ?? ""];

  return (
    <>
      <p className="text-sm">
        <Link href="/ops/company" className={`inline-flex items-center gap-2 text-soft ${link}`}>
          <Arrow className="-rotate-[135deg]" />
          Companies
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="display text-3xl">{company.name}</h1>
        <span className="inline-block rounded-full border border-charcoal bg-white px-2 py-0.5 text-xs font-medium">
          {COMPANY_KINDS[company.kind]}
        </span>
      </div>
      <p className="mt-1 text-sm text-soft">
        {[company.city, company.state].filter(Boolean).join(", ") || "No location given"} · Added{" "}
        {formatDateTime(company.created_at)}
        {application && (
          <>
            {" "}
            from application{" "}
            <Link href={recordHref("manufacturer", application.id)} className={`text-charcoal underline ${link}`}>
              {application.reference}
            </Link>
          </>
        )}
        .
      </p>

      {failed && (
        <p role="alert" className="mt-4 rounded-[3px] border border-error bg-white px-4 py-3 font-medium text-error">
          {failed}
        </p>
      )}
      {saved && !failed && (
        <p role="status" className="mt-4 rounded-[3px] bg-sage px-4 py-3 font-medium">
          {saved}
        </p>
      )}

      <div className="grid items-start gap-x-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section id="people" className={`${section} scroll-mt-6`} aria-labelledby="people-title">
          <h2 id="people-title" className={sectionTitle}>
            People and sign-in
          </h2>
          <p className="mt-1 text-sm text-soft">
            Invited people sign in at /account/login with a link emailed to them. There is no password and no public
            sign-up. {company.kind === "manufacturer" ? "A manufacturer's account never shows who the buyer is." : ""}
          </p>
          <ul className="mt-4 border-t border-hair">
            {people.map((p) => (
              <PersonRow key={p.id} person={p} companyId={company.id} />
            ))}
          </ul>
        </section>

        <section className={section} aria-labelledby="orders-title">
          <h2 id="orders-title" className={sectionTitle}>
            Orders
          </h2>
          {orders.length === 0 ? (
            <p className="mt-3 text-soft">No orders yet.</p>
          ) : (
            <ul className="mt-3 border-t border-hair">
              {orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-hair py-3">
                  <span>
                    <Link href={recordHref("order", o.id)} className={`text-charcoal underline ${link}`}>
                      {o.reference}
                    </Link>
                    <span className="ml-2 text-sm text-soft">{formatDateTime(o.created_at)}</span>
                  </span>
                  <StageTag stage={o.stage} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

const ACCESS_STYLE = {
  none: "bg-band text-soft",
  on: "bg-charcoal text-white",
  off: "border border-error text-error",
} as const;

function PersonRow({ person: p, companyId }: { person: PersonWithAccount; companyId: string }) {
  const ids = (
    <>
      <input type="hidden" name="company_id" value={companyId} />
      <input type="hidden" name="person_id" value={p.id} />
    </>
  );
  return (
    <li className="border-b border-hair py-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{p.name}</span>
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${ACCESS_STYLE[p.access]}`}>
          {ACCESS[p.access]}
        </span>
      </div>
      <p className="mt-1 text-sm">
        <a href={`mailto:${p.email}`} className="underline underline-offset-4">
          {p.email}
        </a>{" "}
        ·{" "}
        <a href={`tel:${p.phone}`} className="underline underline-offset-4">
          {p.phone}
        </a>
      </p>
      {p.access !== "none" && (
        <p className="mt-1 text-xs text-soft">
          {p.invited_at && <>Invited {formatDateTime(p.invited_at)}. </>}
          {p.last_sign_in_at ? <>Last signed in {formatDateTime(p.last_sign_in_at)}.</> : "Hasn't signed in yet."}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        <form action={invite}>
          {ids}
          {p.access === "on" ? (
            <SubmitButton quiet busy="Sending…">
              Send the invite again
            </SubmitButton>
          ) : (
            <SubmitButton busy="Inviting…">{p.access === "off" ? "Turn access back on" : "Invite to sign in"}</SubmitButton>
          )}
        </form>
        {p.access === "on" && (
          <form action={turnOff}>
            {ids}
            <SubmitButton quiet busy="Turning off…">
              Turn off access
            </SubmitButton>
          </form>
        )}
      </div>
      {p.access !== "on" && (
        <p className="mt-2 text-xs text-soft">Emails {p.email} to say they can sign in. The email holds no password or link that signs in.</p>
      )}
    </li>
  );
}
