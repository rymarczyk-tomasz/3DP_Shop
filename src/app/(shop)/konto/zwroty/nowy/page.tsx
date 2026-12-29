import { notFound } from "next/navigation";
import { ReturnForm } from "@/components/returns/ReturnForm";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { accountPaths } from "@/content/pl/account";
import { returnsContent } from "@/content/pl/returns";
import type { ReturnType } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loadReturnFormData } from "@/lib/returns/return-views";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { account: content } = returnsContent;

export const metadata = privatePageMetadata(content.newMetaTitle);

const typeOf = new Map<string, ReturnType>([
  ["odstapienie", "WITHDRAWAL"],
  ["reklamacja", "COMPLAINT"],
]);

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { user } = await requireUser(accountPaths.returns);
  const { zamowienie, rodzaj } = await searchParams;
  const number = Number(firstValue(zamowienie));
  const type = typeOf.get(firstValue(rodzaj) ?? "");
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
      <PageHeading>
        {(type ? returnsContent.pageHeadings[type] : content.newHeading)(data.orderNumber)}
      </PageHeading>
      <Card>
        <ReturnForm
          data={data}
          target={{ kind: "account", orderNumber: data.orderNumber }}
          types={type && [type]}
        />
      </Card>
      <ButtonLink href={accountPaths.returns} variant="secondary">
        {content.back}
      </ButtonLink>
    </div>
  );
}
