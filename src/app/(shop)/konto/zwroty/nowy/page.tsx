import { notFound } from "next/navigation";
import { ReturnForm } from "@/components/returns/ReturnForm";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { accountPaths } from "@/content/pl/account";
import { returnsContent } from "@/content/pl/returns";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loadReturnFormData } from "@/lib/returns/return-views";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { account: content } = returnsContent;

export const metadata = privatePageMetadata(content.newMetaTitle);

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { user } = await requireUser(accountPaths.returns);
  const number = Number(firstValue((await searchParams).zamowienie));
  if (!Number.isInteger(number) || number < 1) notFound();
  // The owner from the session is part of the filter: another customer's number is a 404.
  const order = await db.order.findFirst({
    where: { number, userId: user.id },
    select: { id: true },
  });
  const data = order ? await loadReturnFormData(order.id) : null;
  if (!data) notFound();

  return (
    <div className="space-y-5">
      <PageHeading>{content.newHeading(data.orderNumber)}</PageHeading>
      <Card>
        <ReturnForm data={data} target={{ kind: "account", orderNumber: data.orderNumber }} />
      </Card>
      <ButtonLink href={accountPaths.returns} variant="secondary">
        {content.back}
      </ButtonLink>
    </div>
  );
}
