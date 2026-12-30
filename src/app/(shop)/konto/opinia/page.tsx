import { notFound } from "next/navigation";
import { ReviewPage } from "@/components/reviews/ReviewPage";
import { accountPaths } from "@/content/pl/account";
import { reviewsContent } from "@/content/pl/reviews";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { privatePageMetadata } from "@/lib/seo/metadata";

export const metadata = privatePageMetadata(reviewsContent.form.metaTitle);

type PageProps = { searchParams: Promise<SearchParams> };

export default async function AccountReviewPage({ searchParams }: PageProps) {
  const { user } = await requireUser(accountPaths.orders);
  const number = Number(firstValue((await searchParams).zamowienie));
  if (!Number.isInteger(number) || number < 1 || number > 2_147_483_647) notFound();
  // The owner from the session is part of the filter: another customer's number is a 404.
  const order = await db.order.findFirst({
    where: { number, userId: user.id },
    select: { id: true },
  });
  if (!order) notFound();
  return (
    <ReviewPage
      orderId={order.id}
      target={{ kind: "account", orderNumber: number }}
      backHref={accountPaths.orders}
    />
  );
}
