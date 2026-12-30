import { CheckCircle2, Clock, Smartphone, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CancelOrder } from "@/components/order/CancelOrder";
import { CopyButton } from "@/components/order/CopyButton";
import { InvoiceDownloads } from "@/components/order/InvoiceDownloads";
import { OrderProgress } from "@/components/order/OrderProgress";
import { ParcelTracking } from "@/components/order/ParcelTracking";
import { SummaryRow } from "@/components/ui/SummaryRow";
import { PageHeading } from "@/components/ui/Heading";
import { SectionCard } from "@/components/ui/SectionCard";
import { orderLinkContent } from "@/content/pl/order-link";
import { returnsContent } from "@/content/pl/returns";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { TextLink } from "@/components/ui/TextLink";
import { orderComplaintPath, orderReviewPath, orderWithdrawalPath } from "@/lib/orders/order-path";
import { OrderReviewSection } from "@/components/reviews/OrderReviewSection";
import { loadReviewLinks } from "@/lib/reviews/order-reviews";
import { canReport } from "@/lib/returns/eligibility";
import { loadReturnFormData } from "@/lib/returns/return-views";
import { PaymentAutoRefresh } from "@/components/order/PaymentAutoRefresh";
import { RetryPaymentForm } from "@/components/order/RetryPaymentForm";
import { CartCountSync } from "@/components/shop/CartCountSync";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { findCartId } from "@/lib/cart/cart-store";
import { countCartItems } from "@/lib/cart/cart-view";
import { orderContent as content } from "@/content/pl/order";
import { PaymentMethod } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import { formatDateTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { getOrderView, type OrderView, type PaymentState } from "@/lib/orders/order-view";
import { checkPaymentOnOrderPage } from "@/lib/orders/reconcile-payments";
import { bankTransferTitle, type BankTransferDetails } from "@/lib/payments/bank-transfer";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import { privatePageMetadata } from "@/lib/seo/metadata";

// The token is in the URL, so the page never sends it on as a referrer and is never indexed.
// next.config.ts adds the Referrer-Policy header as well.
export const metadata: Metadata = {
  ...privatePageMetadata(content.metaTitle),
  referrer: "no-referrer",
};

type PageProps = { params: Promise<{ token: string }> };

function BankTransfer({
  order,
  details,
}: {
  order: OrderView;
  details: BankTransferDetails | null;
}) {
  const text = content.payment.bankTransfer;
  if (!details) {
    return <p>{text.missing}</p>;
  }
  const rows = [
    { label: text.recipient, value: details.recipient },
    {
      label: text.account,
      value: details.accountNumber,
      copy: details.accountNumber.replace(/\s/g, ""),
    },
    ...(details.bankName ? [{ label: text.bank, value: details.bankName }] : []),
    {
      label: text.title,
      value: bankTransferTitle(order.number),
      copy: bankTransferTitle(order.number),
    },
    { label: text.amount, value: formatPLN(order.totalGross) },
  ];
  return (
    <>
      <p>{text.intro}</p>
      <dl className="divide-y divide-border rounded-option border border-border">
        {rows.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2"
          >
            <dt className="text-sm text-muted">{row.label}</dt>
            <dd className="col-start-1 font-semibold break-words select-all">{row.value}</dd>
            {row.copy && (
              <dd className="col-start-2 row-span-2 row-start-1">
                <CopyButton
                  value={row.copy}
                  label={text.copy(row.label)}
                  copiedLabel={text.copied}
                />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </>
  );
}

function PaymentSection({
  order,
  token,
  details,
}: {
  order: OrderView;
  token: string;
  details: BankTransferDetails | null;
}) {
  const { payment } = content;
  const deadline = order.paymentDeadlineAt ? formatDateTimePL(order.paymentDeadlineAt) : null;
  const onlineMethod = order.paymentMethod === PaymentMethod.BLIK ? "BLIK" : "ONLINE";

  switch (order.paymentState) {
    case "paid":
      return (
        <p className="flex items-center gap-2 font-semibold text-success">
          <CheckCircle2 aria-hidden className="size-5" /> {payment.paid}
        </p>
      );
    case "cancelled":
      return (
        <>
          <p className="flex items-center gap-2 font-semibold text-danger">
            <XCircle aria-hidden className="size-5" /> {payment.cancelled}
          </p>
          <p className="text-muted">{payment.cancelledPaidAnyway}</p>
        </>
      );
    case "bank_transfer":
      return (
        <>
          <BankTransfer order={order} details={details} />
          {deadline && (
            <p className="text-sm text-muted">{payment.bankTransfer.deadline(deadline)}</p>
          )}
        </>
      );
    case "blik_pending":
    case "checking": {
      const text = order.paymentState === "blik_pending" ? payment.blikPending : payment.checking;
      const Icon = order.paymentState === "blik_pending" ? Smartphone : Clock;
      return (
        <>
          <div role="status" className="flex gap-3 rounded-option bg-info-soft p-4 text-info">
            <Icon aria-hidden className="size-6 shrink-0" />
            <div>
              <p className="font-semibold">{text.heading}</p>
              <p className="text-sm">{text.text}</p>
            </div>
          </div>
          <PaymentAutoRefresh
            startedAt={(order.lastAttemptAt ?? new Date()).toISOString()}
            slowMessage={payment.checking.slow}
          >
            <RetryPaymentForm token={token} method={onlineMethod} />
          </PaymentAutoRefresh>
        </>
      );
    }
    case "retry":
      return (
        <>
          <p className="font-semibold">{payment.failed}</p>
          {deadline && <p className="text-sm text-muted">{payment.deadline(deadline)}</p>}
          <RetryPaymentForm token={token} method={onlineMethod} />
        </>
      );
  }
}

// Where the parcel is. A cancelled or refunded order has none.
function orderStateText({ status, estimatedDispatchDays }: OrderView): string | null {
  switch (status) {
    case "SHIPPED":
      return content.shipped;
    case "DELIVERED":
      return content.delivered;
    case "CANCELLED":
    case "REFUNDED":
      return null;
    default:
      return content.dispatch(estimatedDispatchDays);
  }
}

// Thanks only when the order goes on by itself; a payment that failed or has not arrived says so.
function JustPlaced({ state }: { state: PaymentState }) {
  if (state === "cancelled") return null;
  const isSettled = state === "paid" || state === "bank_transfer";
  return (
    <p className={cn("font-semibold", isSettled && "text-success")}>{content.justPlaced[state]}</p>
  );
}

export default async function OrderPage({ params }: PageProps) {
  const { token } = await params;
  const orderId = await findOrderIdByAccessToken(token);
  if (!orderId) {
    notFound();
  }
  // A customer back from the operator sees "Opłacone" even if the notification is late.
  await checkPaymentOnOrderPage(orderId);
  const [order, details, returns, cartCount, reviewLinks] = await Promise.all([
    getOrderView(orderId),
    getBankTransferDetails(),
    loadReturnFormData(orderId),
    // Empty right after the order; later the customer may be shopping again.
    findCartId().then(countCartItems),
    loadReviewLinks([orderId]),
  ]);
  const { items } = content;
  const mayWithdraw = returns !== null && canReport(returns, "WITHDRAWAL");
  const mayComplain = returns !== null && canReport(returns, "COMPLAINT");
  const stateText = orderStateText(order);
  const reviews = reviewLinks.get(orderId);

  return (
    <div className="page-shell py-8">
      <CartCountSync count={cartCount} />
      <div className="mx-auto flex max-w-3xl flex-col gap-5">
        <Card className="space-y-3">
          {order.justPlaced && <JustPlaced state={order.paymentState} />}
          <div className="flex flex-wrap items-center gap-3">
            <PageHeading>{content.heading(order.number)}</PageHeading>
            <OrderStatusBadge status={order.status} />
          </div>
          {stateText && <p>{stateText}</p>}
          <OrderProgress progress={order.progress} />
          {order.justPlaced && <p className="text-sm text-muted">{content.emailSent}</p>}
        </Card>

        <SectionCard title={content.payment.heading}>
          <PaymentSection order={order} token={token} details={details} />
          {order.canCancel && <CancelOrder target={{ kind: "guest", token }} />}
        </SectionCard>

        <SectionCard title={items.heading}>
          <ul className="divide-y divide-border">
            {order.items.map((item, index) => (
              <li key={index} className="flex justify-between gap-4 py-2">
                <span>
                  {item.name} <span className="text-muted">{items.quantity(item.quantity)}</span>
                </span>
                <span className="whitespace-nowrap">{formatPLN(item.lineGross)}</span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-t border-border pt-4 text-[15px]">
            <SummaryRow label={items.products}>{formatPLN(order.itemsGross)}</SummaryRow>
            {order.discounts.map(({ label, amountGross }, index) => (
              <SummaryRow key={index} label={label} discount>
                −{formatPLN(amountGross)}
              </SummaryRow>
            ))}
            <SummaryRow
              label={
                <>
                  {items.shipping}: {order.shippingName}
                </>
              }
            >
              {order.shippingGross === 0 ? items.free : formatPLN(order.shippingGross)}
            </SummaryRow>
            <dt className="font-display text-xl uppercase">{items.total}</dt>
            <dd className="text-right font-display text-xl">{formatPLN(order.totalGross)}</dd>
          </dl>
        </SectionCard>

        <SectionCard title={content.delivery.heading}>
          <p className="font-semibold">{order.shippingName}</p>
          {order.pickupPoint && (
            <p>
              {order.pickupPoint.name}, {order.pickupPoint.address}
            </p>
          )}
          {order.shippingAddress && <p>{order.shippingAddress}</p>}
          <ParcelTracking tracking={order.tracking} />
        </SectionCard>

        {order.invoice && (
          <SectionCard title={content.invoice.heading}>
            <div>
              <p>{order.invoice.companyName}</p>
              <p className="text-muted">{content.invoice.nip(order.invoice.nip)}</p>
            </div>
            {order.documents.length > 0 && (
              <div className="flex flex-wrap gap-3">
                <InvoiceDownloads invoices={order.documents} token={token} />
              </div>
            )}
          </SectionCard>
        )}

        {reviews && <OrderReviewSection links={reviews} href={orderReviewPath(token)} />}

        {returns && (mayWithdraw || mayComplain) && (
          <SectionCard title={returnsContent.orderPage.heading}>
            <p>{returnsContent.orderPage.intro}</p>
            <div className="flex flex-wrap gap-3">
              {mayWithdraw && (
                <ButtonLink href={orderWithdrawalPath(token)} variant="secondary">
                  {withdrawalContent.linkLabel}
                </ButtonLink>
              )}
              {mayComplain && (
                <ButtonLink href={orderComplaintPath(token)} variant="secondary">
                  {returnsContent.account.complain}
                </ButtonLink>
              )}
            </div>
            <p className="text-sm text-muted">
              {returnsContent.afterLinkExpires}{" "}
              <TextLink href={orderLinkContent.path}>{orderLinkContent.linkLabel}</TextLink>
            </p>
          </SectionCard>
        )}

        <ButtonLink href="/" variant="secondary" className="self-center">
          {content.backToShop}
        </ButtonLink>
      </div>
    </div>
  );
}
