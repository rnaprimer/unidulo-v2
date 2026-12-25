import Link from "next/link";
import { Suspense } from "react";
import { STAGES, formatRupees, isOrderOverdue, isStage, labelFor, pageCount, parsePage, PAGE_SIZE } from "@/lib/records";
import { PACKAGING_TYPES } from "@/lib/schemas";
import { listOrders, type OrderListRow } from "@/lib/server/ops";
import { Loading, OverdueTag, PageTitle, StageTag, formatDate, formatDateTime, link, panel, recordHref } from "../../shared";

// Every order, newest first: /ops/order. This folder's fixed name wins over the
// [kind] folder beside it, so /ops/order never reaches the records list.
// Reads the sign-in cookie, so it can't be built ahead of time (see the console layout).
export const instant = false;

export default function OrdersPage(props: PageProps<"/ops/order">) {
  return (
    <Suspense fallback={<Loading what="orders" />}>
      <List {...props} />
    </Suspense>
  );
}

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

function ordersHref(stage: string | null = null, page = 1) {
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return `/ops/order${text ? `?${text}` : ""}`;
}

const chipClass = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm ${on ? "border-charcoal bg-charcoal text-white" : "border-hair bg-white hover:border-charcoal"}`;
const cell = "px-4 py-3 align-top";

async function List({ searchParams }: PageProps<"/ops/order">) {
  const query = await searchParams;
  const wanted = one(query.stage);
  const stage = isStage(wanted) ? wanted : null;
  const page = parsePage(one(query.page));

  // listOrders checks the owner before it reads anything.
  const { rows, total } = await listOrders(stage, page);
  const pages = pageCount(total);
  const first = (page - 1) * PAGE_SIZE + 1;

  return (
    <>
      <PageTitle label="Records" title="Orders">
        Every order, newest first. An order is made from a quote request once the buyer accepts your quote.
      </PageTitle>

      <nav aria-label="Stage filter" className="mt-6 flex flex-wrap items-center gap-2">
        <span className="text-sm text-soft">Stage:</span>
        <Link href={ordersHref()} aria-current={!stage ? "true" : undefined} className={chipClass(!stage)}>
          All
        </Link>
        {Object.entries(STAGES).map(([key, label]) => (
          <Link key={key} href={ordersHref(key)} aria-current={key === stage ? "true" : undefined} className={chipClass(key === stage)}>
            {label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className={`${panel} mt-6 p-5 text-soft`}>
          {page > 1
            ? "There is nothing on this page."
            : stage
              ? `No orders at the stage “${labelFor(STAGES, stage)}”.`
              : "No orders yet. Open a quote request, record the quotes, and make the order once the buyer accepts."}{" "}
          {(page > 1 || stage) && (
            <Link href={ordersHref()} className={`text-charcoal ${link}`}>
              Show all
            </Link>
          )}
        </p>
      ) : (
        <>
          <p className="mt-5 text-sm text-soft">
            Showing {first}–{first + rows.length - 1} of {total}
          </p>
          <div role="region" aria-label="Orders table" tabIndex={0} className={`${panel} mt-2 overflow-x-auto`}>
            <table className="w-full min-w-[56rem] border-collapse text-left text-sm">
              <thead className="border-b border-hair bg-band text-xs tracking-wide text-soft uppercase">
                <tr>
                  <th scope="col" className={cell}>Order</th>
                  <th scope="col" className={cell}>Buyer</th>
                  <th scope="col" className={cell}>Manufacturer</th>
                  <th scope="col" className={cell}>Packaging, quantity</th>
                  <th scope="col" className={cell}>Buyer pays</th>
                  <th scope="col" className={cell}>Stage</th>
                  <th scope="col" className={cell}>Next action</th>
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
                <Link href={ordersHref(stage, page - 1)} className={`text-charcoal ${link}`}>
                  Newer
                </Link>
              ) : (
                <span className="text-soft">Newer</span>
              )}
              <span>
                Page {page} of {pages}
              </span>
              {page < pages ? (
                <Link href={ordersHref(stage, page + 1)} className={`text-charcoal ${link}`}>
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

function Row({ row }: { row: OrderListRow }) {
  const overdue = isOrderOverdue(row.stage, row.next_action_due);
  return (
    <tr className={`border-b border-hair last:border-b-0 hover:bg-page ${overdue ? "bg-error/5" : ""}`}>
      <td className={`${cell} whitespace-nowrap`}>
        <Link href={recordHref("order", row.id)} className={`text-charcoal underline ${link}`}>
          {row.reference}
        </Link>
        <div className="mt-1 text-xs text-soft">
          {row.rfqReference} · {formatDateTime(row.created_at)}
        </div>
      </td>
      <td className={`${cell} min-w-36`}>{row.buyer}</td>
      <td className={`${cell} min-w-36`}>{row.manufacturer}</td>
      <td className={cell}>
        {labelFor(PACKAGING_TYPES, row.packaging_type)}
        <div className="text-soft">{row.quantity.toLocaleString("en-IN")} pieces</div>
      </td>
      <td className={`${cell} whitespace-nowrap tabular-nums`}>{formatRupees(row.amount_paise)}</td>
      <td className={cell}>
        <StageTag stage={row.stage} />
      </td>
      <td className={cell}>
        {row.next_action || <span className="text-soft">None</span>}
        {row.next_action_due && <div className="mt-1 text-xs text-soft">Due {formatDate(row.next_action_due)}</div>}
        {overdue && (
          <div className="mt-1">
            <OverdueTag />
          </div>
        )}
      </td>
    </tr>
  );
}
