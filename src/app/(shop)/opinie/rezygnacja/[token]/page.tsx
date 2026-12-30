import type { Metadata } from "next";
import { connection } from "next/server";
import { WithdrawalButton } from "@/components/reviews/WithdrawalButton";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { reviewsContent } from "@/content/pl/reviews";
import { readWithdrawalToken } from "@/lib/reviews/links";
import { privatePageMetadata } from "@/lib/seo/metadata";

const { withdrawal: content } = reviewsContent;

// The token is in the address: never passed on as a referrer (next.config.ts too), never indexed.
export const metadata: Metadata = {
  ...privatePageMetadata(content.metaTitle),
  referrer: "no-referrer",
};

type PageProps = { params: Promise<{ token: string }> };

// Opening the link changes nothing, because mail scanners open links too; only the button does.
export default async function WithdrawReviewRequestPage({ params }: PageProps) {
  // Never kept in the page cache, and the policy of this page needs a fresh nonce.
  await connection();
  const { token } = await params;
  const scope = readWithdrawalToken(token);
  return (
    <div className="page-shell py-8">
      <Card className="mx-auto max-w-2xl space-y-5">
        <PageHeading size="form">{content.title}</PageHeading>
        {scope ? (
          <WithdrawalButton
            token={token}
            text={scope.orderId ? content.oneOrder : content.allOrders}
          />
        ) : (
          <p>{content.errors.invalid_token}</p>
        )}
      </Card>
    </div>
  );
}
