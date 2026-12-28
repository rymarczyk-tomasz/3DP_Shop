import Link from "next/link";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminContent } from "@/content/pl/admin";
import { ordersHref } from "@/lib/admin/order-paths";
import type { ToPrintRow } from "@/lib/types/admin";
import { DashboardCard } from "./DashboardCard";

const { toPrint } = adminContent.dashboard;

// Units per product in paid, unsent orders, most first (docs/ARCHITECTURE.md, "Do wydrukowania").
export function ToPrintList({ rows }: { rows: readonly ToPrintRow[] }) {
  return (
    <DashboardCard heading={toPrint.heading} empty={rows.length === 0 && toPrint.empty}>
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
      <Link
        href={ordersHref({ status: "PAID" })}
        className={compactLinkStyles("mt-3 font-semibold")}
      >
        {toPrint.orders}
      </Link>
    </DashboardCard>
  );
}
