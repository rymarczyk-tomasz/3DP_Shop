import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { devPaymentContent as content } from "@/content/pl/dev-payment";
import { areMockProvidersAllowed, readMockSecret } from "@/lib/integrations/mock-guard";
import { mockCheckoutPayload, mockCheckoutSchema } from "@/lib/integrations/mock/payments";
import { isMockSignatureValid } from "@/lib/integrations/mock/signature";
import { formatPLN } from "@/lib/money";
import type { SearchParams } from "@/lib/search-params";
import { simulateMockPayment } from "./actions";

export const metadata: Metadata = {
  title: content.metaTitle,
  robots: { index: false, follow: false },
  // Not "no-referrer": before the page is interactive the form would send no Origin, and Next.js
  // refuses such an action.
  referrer: "same-origin",
};

type PageProps = {
  params: Promise<{ externalId: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function MockPaymentPage({ params, searchParams }: PageProps) {
  await connection();
  if (!areMockProvidersAllowed()) notFound();

  const { externalId } = await params;
  const query = await searchParams;
  const parsed = mockCheckoutSchema.safeParse({ ...query, externalId });
  const signature = typeof query.sig === "string" ? query.sig : null;
  if (
    !parsed.success ||
    !isMockSignatureValid(mockCheckoutPayload(parsed.data), signature, readMockSecret())
  ) {
    notFound();
  }
  const checkout = parsed.data;

  const hidden = {
    externalId: checkout.externalId,
    amountGross: String(checkout.amountGross),
    orderNumber: String(checkout.orderNumber),
    returnUrl: checkout.returnUrl,
    notifyUrl: checkout.notifyUrl,
    sig: signature ?? "",
  };

  return (
    <main className="page-shell flex min-h-dvh items-center justify-center py-8 pb-safe">
      <Card className="flex w-full max-w-md flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-4xl uppercase">{content.heading}</h1>
          <p className="text-muted">{content.notice}</p>
        </div>
        <dl className="flex flex-col gap-1">
          <dt className="text-muted">{content.order(checkout.orderNumber)}</dt>
          <dd className="font-display text-3xl">
            <span className="sr-only">{content.amount}: </span>
            {formatPLN(checkout.amountGross)}
          </dd>
        </dl>
        <form action={simulateMockPayment} className="flex flex-col gap-3">
          {Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <Button type="submit" name="outcome" value="succeeded">
            {content.succeed}
          </Button>
          <Button type="submit" name="outcome" value="failed" variant="danger">
            {content.fail}
          </Button>
          <Button type="submit" name="outcome" value="wrong_amount" variant="ghost">
            {content.wrongAmount}
          </Button>
          <p className="text-sm text-muted">{content.wrongAmountHint}</p>
        </form>
      </Card>
    </main>
  );
}
