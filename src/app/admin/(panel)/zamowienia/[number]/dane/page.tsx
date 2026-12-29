import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderCorrectionForm } from "@/components/admin/orders/OrderCorrectionForm";
import { BackLink } from "@/components/shop/BackLink";
import { FormAlert } from "@/components/ui/FormAlert";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminOrdersContent, orderActionErrors } from "@/content/pl/admin-orders";
import { getOrderCorrection } from "@/lib/admin/order-correction";
import { orderCorrectionHref, orderHref, parseOrderNumber } from "@/lib/admin/order-paths";
import { requireAdmin } from "@/lib/auth/session";

const { correction: content, title } = adminOrdersContent;

type CorrectionPageProps = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: CorrectionPageProps): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  return {
    title: { absolute: adminContent.metaTitle(number === null ? title : content.title(number)) },
  };
}

export default async function OrderCorrectionPage({ params }: CorrectionPageProps) {
  const number = parseOrderNumber((await params).number);
  await requireAdmin(number === null ? adminPaths.orders : orderCorrectionHref(number));
  if (number === null) notFound();
  const correction = await getOrderCorrection(number);
  if (!correction) notFound();
  if ("refusal" in correction) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <div>
          <BackLink href={orderHref(number)} label={content.back(number)} />
          <PageHeading size="panel">{content.blocked}</PageHeading>
        </div>
        <FormAlert tone="info">{orderActionErrors[correction.refusal]}</FormAlert>
      </div>
    );
  }
  return <OrderCorrectionForm {...correction} />;
}
