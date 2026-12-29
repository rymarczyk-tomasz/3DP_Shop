import { notFound } from "next/navigation";
import { CancelOrder } from "@/components/order/CancelOrder";
import { ReturnForm } from "@/components/returns/ReturnForm";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { returnsContent } from "@/content/pl/returns";
import { withdrawalContent } from "@/content/pl/withdrawal";
import type { ReturnType } from "@/generated/prisma/enums";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { orderPagePath } from "@/lib/orders/order-path";
import { loadReturnFormData } from "@/lib/returns/return-views";

// One statement about one order, opened with the token of the order link.
export async function GuestReturnPage({ token, type }: { token: string; type: ReturnType }) {
  const orderId = await findOrderIdByAccessToken(token);
  const data = orderId ? await loadReturnFormData(orderId) : null;
  if (!data) notFound();
  const unpaid = type === "WITHDRAWAL" && data.unpaid;

  return (
    <div className="page-shell py-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <PageHeading>{returnsContent.pageHeadings[type](data.orderNumber)}</PageHeading>
        <Card className="space-y-4">
          {unpaid ? (
            <>
              <p>{withdrawalContent.orderPage.unpaid}</p>
              <CancelOrder target={{ kind: "guest", token }} />
            </>
          ) : (
            <ReturnForm data={data} target={{ kind: "guest", token }} types={[type]} />
          )}
        </Card>
        <ButtonLink href={orderPagePath(token)} variant="secondary">
          {withdrawalContent.orderPage.back}
        </ButtonLink>
      </div>
    </div>
  );
}
