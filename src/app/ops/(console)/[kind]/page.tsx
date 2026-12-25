import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { KINDS, isKind, isOverdue, isStatus, labelFor, pageCount, parsePage, PAGE_SIZE, type Kind } from "@/lib/records";
import { PACKAGING_TYPES } from "@/lib/schemas";
import { listRecords, type ListRow } from "@/lib/server/ops";
import { Loading, OverdueTag, PageTitle, StatusTag, formatDate, formatDateTime, link, listHref, panel, recordHref, statusLabel } from "../../shared";

// The list of one kind of record, newest first: /ops/rfq or /ops/manufacturer.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function ListPage(props: PageProps<"/ops/[kind]">) {
  return (
    <Suspense fallback={<Loading what="records" />}>
      <List {...props} />
    </Suspense>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-charcoal bg-charcoal text-white" : "border-hair bg-white hover:border-charcoal"}`;
const cell = "px-4 py-3 align-top";

async function List({ params, searchParams }: PageProps<"/ops/[kind]">) {
  const [{ kind: kindParam }, query] = await Promise.all([params, searchParams]);
  if (!isKind(kindParam)) notFound();
  const kind: Kind = kindParam;
  const wanted = one(query.status);
  const status = isStatus(kind, wanted) ? wanted : null;
  const page = parsePage(one(query.page));

  // listRecords checks the owner before it reads anything.
  const { rows, total } = await listRecords(kind, status, page);
  const pages = pageCount(total);
  const first = (page - 1) * PAGE_SIZE + 1;

  return (
    <>
      <PageTitle label="Records" title={KINDS[kind].label}>
        {kind === "rfq"
          ? "Every quote request sent through the website, newest first."
          : "Every manufacturer that applied through the website, newest first."}
      </PageTitle>

      <nav aria-label="Status filter" className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-sm text-soft">Status:</span>
        <Link href={listHref(kind)} aria-current={!status ? "true" : undefined} className={chipClass(!status)}>
          All
        </Link>
        {KINDS[kind].statuses.map((s) => (
          <Link key={s} href={listHref(kind, s)} aria-current={s === status ? "true" : undefined} className={chipClass(s === status)}>
            {statusLabel(s)}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className={`${panel} mt-6 p-5 text-soft`}>
          {page > 1
            ? "There is nothing on this page."
            : status
              ? `No ${KINDS[kind].label.toLowerCase()} with the status “${status}”.`
              : `No ${KINDS[kind].label.toLowerCase()} yet. New ones appear here as soon as a form is sent.`}{" "}
          {(page > 1 || status) && (
            <Link href={listHref(kind)} className={`text-charcoal ${link}`}>
              Show all
            </Link>
          )}
        </p>
      ) : (
        <>
          <p className="mt-5 text-sm text-soft">
            Showing {first}–{first + rows.length - 1} of {total}
          </p>
          {/* On a narrow screen the table scrolls sideways rather than squashing. */}
          <div
            role="region"
            aria-label={`${KINDS[kind].label} table`}
            tabIndex={0}
            className={`${panel} mt-2 overflow-x-auto`}
          >
            <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
              <thead className="border-b border-hair bg-band text-xs tracking-wide text-soft uppercase">
                <tr>
                  <th scope="col" className={cell}>Reference</th>
                  <th scope="col" className={cell}>Received</th>
                  <th scope="col" className={cell}>Name / company</th>
                  <th scope="col" className={cell}>{kind === "rfq" ? "Packaging, quantity" : "Products"}</th>
                  <th scope="col" className={cell}>Status</th>
                  <th scope="col" className={cell}>Next action</th>
                  <th scope="col" className={cell}>Due</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.id} kind={kind} row={row} />
                ))}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-4 text-sm">
              {page > 1 ? (
                <Link href={listHref(kind, status, page - 1)} className={`text-charcoal ${link}`}>
                  Newer
                </Link>
              ) : (
                <span className="text-soft">Newer</span>
              )}
              <span>
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={listHref(kind, status, page + 1)} className={`text-charcoal ${link}`}>
                  Older
                </Link>
              ) : (
                <span className="text-soft">Older</span>
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}

function Row({ kind, row }: { kind: Kind; row: ListRow }) {
  const overdue = isOverdue(kind, row.status, row.next_action_due);
  const company = kind === "rfq" ? row.company : row.company_name;
  return (
    <tr className={`border-b border-hair last:border-b-0 hover:bg-page ${overdue ? "bg-error/5" : ""}`}>
      <td className={`${cell} whitespace-nowrap`}>
        <Link href={recordHref(kind, row.id)} className={`text-charcoal underline ${link}`}>
          {row.reference}
        </Link>
        {!row.notified_at && <div className="mt-1 text-xs font-medium text-error">Alert not sent</div>}
        {/* On a phone the status and due columns are off to the right, so repeat them here. */}
        <div className="mt-1 flex flex-wrap gap-1 md:hidden">
          <StatusTag status={row.status} />
          {overdue && <OverdueTag />}
        </div>
      </td>
      <td className={`${cell} whitespace-nowrap`}>{formatDateTime(row.created_at)}</td>
      <td className={`${cell} min-w-40`}>
        {row.contact_name}
        {company && <div className="text-soft">{company}</div>}
      </td>
      <td className={cell}>
        {kind === "rfq" ? (
          <>
            {labelFor(PACKAGING_TYPES, row.packaging_type ?? "")}
            <div className="text-soft">{row.quantity?.toLocaleString("en-IN")} pieces</div>
          </>
        ) : (
          (row.products ?? []).map((p) => labelFor(PACKAGING_TYPES, p)).join(", ")
        )}
      </td>
      <td className={cell}>
        <StatusTag status={row.status} />
      </td>
      <td className={cell}>{row.next_action || <span className="text-soft">None</span>}</td>
      <td className={`${cell} whitespace-nowrap`}>
        {row.next_action_due ? formatDate(row.next_action_due) : <span className="text-soft">None</span>}
        {overdue && (
          <div className="mt-1">
            <OverdueTag />
          </div>
        )}
      </td>
    </tr>
  );
}
