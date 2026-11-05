import type { Metadata } from "next";
import { OrderCard } from "@/components/account/OrderCard";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listAccountOrders } from "@/lib/account/orders";
import { requireUser } from "@/lib/auth/session";

const { orders: content } = accountContent;

export const metadata: Metadata = {
  title: { absolute: content.metaTitle },
  robots: { index: false, follow: false },
};

function pageFrom(value: string | string[] | undefined): number {
  const page = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(page) && page > 1 && page < 10_000 ? page : 1;
}

export default async function AccountOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireUser(accountPaths.orders);
  const page = pageFrom((await searchParams).strona);
  const { orders, hasMore } = await listAccountOrders(user.id, page);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>
      {orders.length === 0 ? (
        <Card className="space-y-4">
          <p>{content.empty}</p>
          <ButtonLink href="/">{content.emptyCta}</ButtonLink>
        </Card>
      ) : (
        <ul className="space-y-4">
          {orders.map((order, index) => (
            <li key={order.number}>
              <OrderCard order={order} open={page === 1 && index === 0} />
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <ButtonLink href={`${accountPaths.orders}?strona=${page + 1}`} variant="secondary">
          {content.showMore}
        </ButtonLink>
      )}
    </div>
  );
}
