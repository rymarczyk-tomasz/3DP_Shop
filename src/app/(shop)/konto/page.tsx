import { OrderCard } from "@/components/account/OrderCard";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listAccountOrders } from "@/lib/account/orders";
import { requireUser } from "@/lib/auth/session";
import { parsePage, type SearchParams } from "@/lib/search-params";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { orders: content } = accountContent;

export const metadata = privatePageMetadata(content.metaTitle);

export default async function AccountOrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { user } = await requireUser(accountPaths.orders);
  const page = parsePage((await searchParams).strona, 9_999);
  const { orders, hasMore } = await listAccountOrders(user.id, page);

  return (
    <div className="space-y-5">
      <PageHeading>{content.heading}</PageHeading>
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
