import Link from "next/link";
import { Suspense } from "react";
import { COMPANY_KINDS, isCompanyKind, pageCount, parsePage, PAGE_SIZE } from "@/lib/records";
import { listCompanies, type CompanyListRow } from "@/lib/server/ops";
import { Loading, PageTitle, formatDateTime, link, panel } from "../../shared";

// Every buyer and manufacturer company, by name: /ops/company. This folder's
// fixed name wins over the [kind] folder beside it.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function CompaniesPage(props: PageProps<"/ops/company">) {
  return (
    <Suspense fallback={<Loading what="companies" />}>
      <List {...props} />
    </Suspense>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function companiesHref(kind: string | null = null, page = 1) {
  const query = new URLSearchParams();
  if (kind) query.set("kind", kind);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/ops/company${text ? `?${text}` : ""}`;
}

const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-charcoal bg-charcoal text-white" : "border-hair bg-white hover:border-charcoal"}`;
const cell = "px-4 py-3 align-top";

async function List({ searchParams }: PageProps<"/ops/company">) {
  const query = await searchParams;
  const wanted = one(query.kind);
  const kind = isCompanyKind(wanted) ? wanted : null;
  const page = parsePage(one(query.page));

  // listCompanies checks the owner before it reads anything.
  const { rows, total } = await listCompanies(kind, page);
  const pages = pageCount(total);
  const first = (page - 1) * PAGE_SIZE + 1;

  return (
    <>
      <PageTitle label="Records" title="Companies">
        Buyers and manufacturers you work with. A buyer is added when you make their first order; a manufacturer
        when you add an approved application. Open a company to invite its people to sign in.
      </PageTitle>

      <nav aria-label="Kind filter" className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-sm text-soft">Show:</span>
        <Link href={companiesHref()} aria-current={!kind ? "true" : undefined} className={chipClass(!kind)}>
          All
        </Link>
        {Object.entries(COMPANY_KINDS).map(([key, label]) => (
          <Link key={key} href={companiesHref(key)} aria-current={key === kind ? "true" : undefined} className={chipClass(key === kind)}>
            {label}s
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className={`${panel} mt-6 p-5 text-soft`}>
          {page > 1
            ? "There is nothing on this page."
            : kind === "buyer"
              ? "No buyers yet. A buyer is added when you make their first order."
              : kind === "manufacturer"
                ? "No manufacturers yet. Approve an application, then add it to manufacturers."
                : "No companies yet. Manufacturers come from approved applications, buyers from their first order."}{" "}
          {(page > 1 || kind) && (
            <Link href={companiesHref()} className={`text-charcoal ${link}`}>
              Show all
            </Link>
          )}
        </p>
      ) : (
        <>
          <p className="mt-5 text-sm text-soft">
            Showing {first}–{first + rows.length - 1} of {total}
          </p>
          <div role="region" aria-label="Companies table" tabIndex={0} className={`${panel} mt-2 overflow-x-auto`}>
            <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
              <thead className="border-b border-hair bg-band text-xs tracking-wide text-soft uppercase">
                <tr>
                  <th scope="col" className={cell}>Company</th>
                  <th scope="col" className={cell}>Kind</th>
                  <th scope="col" className={cell}>People</th>
                  <th scope="col" className={cell}>Can sign in</th>
                  <th scope="col" className={cell}>Orders</th>
                  <th scope="col" className={cell}>Added</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
              {page > 1 ? (
                <Link href={companiesHref(kind, page - 1)} className={`text-charcoal ${link}`}>
                  Previous
                </Link>
              ) : (
                <span className="text-soft">Previous</span>
              )}
              <span>
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={companiesHref(kind, page + 1)} className={`text-charcoal ${link}`}>
                  Next
                </Link>
              ) : (
                <span className="text-soft">Next</span>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}

function Row({ row }: { row: CompanyListRow }) {
  return (
    <tr className="border-b border-hair last:border-b-0 hover:bg-page">
      <td className={`${cell} min-w-48`}>
        <Link href={`/ops/company/${row.id}`} className={`text-charcoal underline ${link}`}>
          {row.name}
        </Link>
        {(row.city || row.state) && <div className="mt-1 text-xs text-soft">{[row.city, row.state].filter(Boolean).join(", ")}</div>}
      </td>
      <td className={cell}>{COMPANY_KINDS[row.kind]}</td>
      <td className={`${cell} tabular-nums`}>{row.people}</td>
      <td className={`${cell} tabular-nums`}>{row.accountsOn === 0 ? <span className="text-soft">None</span> : row.accountsOn}</td>
      <td className={`${cell} tabular-nums`}>{row.orders}</td>
      <td className={`${cell} whitespace-nowrap`}>{formatDateTime(row.created_at)}</td>
    </tr>
  );
}
