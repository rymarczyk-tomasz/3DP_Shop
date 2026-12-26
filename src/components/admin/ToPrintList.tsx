import Link from "next/link";
import { adminContent } from "@/content/pl/admin";
import { ordersHref } from "@/lib/admin/order-paths";
import type { ToPrintRow } from "@/lib/types/admin";

const { toPrint } = adminContent.dashboard;

// Units per product in paid, unsent orders, most first (docs/ARCHITECTURE.md, "Do wydrukowania").
export function ToPrintList({ rows }: { rows: readonly ToPrintRow[] }) {
  return (
    <section className="rounded-card bg-surface p-5">
      <h2 className="text-lg font-bold">{toPrint.heading}</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-muted">{toPrint.empty}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {rows.map((row) => (
            <li
              key={row.sku}
              className="flex items-center justify-between gap-4 rounded-field bg-admin-bg px-3 py-2.5"
            >
              <span className="min-w-0 break-words">{row.name}</span>
              <span className="shrink-0 font-bold text-info">{toPrint.quantity(row.quantity)}</span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <Link
          href={ordersHref({ status: "PAID" })}
          className="mt-3 inline-flex min-h-tap items-center font-semibold text-accent-text underline underline-offset-4"
        >
          {toPrint.orders}
        </Link>
      )}
    </section>
  );
}
