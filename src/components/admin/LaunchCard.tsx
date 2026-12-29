import { Circle } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { launchContent as content } from "@/content/pl/launch-checklist";
import { productEditPath } from "@/lib/admin/product-paths";
import type { LaunchChecklist, LaunchItem } from "@/lib/types/launch-checklist";
import { DashboardCard } from "./DashboardCard";

// One product is already the target of the item itself, so its name is only read.
function ItemProducts({ total, rows }: NonNullable<LaunchItem["products"]>) {
  return (
    <p className="text-[13px]">
      {rows.map(({ id, name }) =>
        total === 1 ? (
          name
        ) : (
          <Link key={id} href={productEditPath(id)} className={compactLinkStyles("mr-3")}>
            <span className="min-w-0 wrap-anywhere">{name}</span>
          </Link>
        ),
      )}
      {total > rows.length && (
        <span className="whitespace-nowrap">{content.more(total - rows.length)}</span>
      )}
    </p>
  );
}

// What is still to do before the shop opens. Gone once everything required is done.
export function LaunchCard({ checklist }: { checklist: LaunchChecklist }) {
  if (!checklist) return null;
  const { done, total, open } = checklist;
  return (
    <DashboardCard heading={content.heading} aside={content.progress(done, total)}>
      <p className="mt-1 text-muted">{content.intro}</p>
      <ul className="mt-3 grid gap-x-6 gap-y-2 lg:grid-cols-2">
        {open.map(({ id, href, optional, products }) => {
          const { title, text } = content.items[id];
          return (
            <li key={id} className="flex gap-3">
              <Circle aria-hidden className="mt-3.5 size-4 shrink-0 text-accent-text" />
              <div className="min-w-0">
                <Link href={href} className={compactLinkStyles("mr-2 font-semibold")}>
                  {title}
                </Link>
                {optional && <Badge tone="neutral">{content.optional}</Badge>}
                {text && <p className="text-[13px] text-muted">{text}</p>}
                {products && <ItemProducts {...products} />}
              </div>
            </li>
          );
        })}
      </ul>
    </DashboardCard>
  );
}
