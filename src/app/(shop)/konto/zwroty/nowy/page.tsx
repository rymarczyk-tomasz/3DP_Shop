import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReturnForm } from "@/components/returns/ReturnForm";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountPaths } from "@/content/pl/account";
import { returnsContent } from "@/content/pl/returns";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { loadReturnFormData } from "@/lib/returns/return-views";

const { account: content } = returnsContent;

export const metadata: Metadata = {
  title: { absolute: content.newMetaTitle },
  robots: { index: false, follow: false },
};

export default async function NewReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user } = await requireUser(accountPaths.returns);
  const raw = (await searchParams).zamowienie;
  const number = Number(Array.isArray(raw) ? raw[0] : raw);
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
      <h1 className="font-display text-[32px] uppercase md:text-5xl">
        {content.newHeading(data.orderNumber)}
      </h1>
      <Card>
        <ReturnForm data={data} target={{ kind: "account", orderNumber: data.orderNumber }} />
      </Card>
      <ButtonLink href={accountPaths.returns} variant="secondary">
        {content.back}
      </ButtonLink>
    </div>
  );
}
