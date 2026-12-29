import { emailContent as content } from "@/content/pl/emails";
import { PaymentMethod, type InvoiceKind } from "@/generated/prisma/enums";
import {
  Divider,
  EmailButton,
  EmailLayout,
  Heading,
  Muted,
  Paragraphs,
  Rows,
  Subheading,
  Text,
} from "@/lib/email/components";
import { formatDateTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { OrderDiscount } from "@/lib/orders/order-discounts";
import type { BankTransferDetails } from "@/lib/payments/bank-transfer";
import { bankTransferTitle } from "@/lib/payments/bank-transfer";

export type OrderEmailData = {
  number: number;
  customerName: string;
  items: { name: string; quantity: number; lineGross: number }[];
  itemsGross: number;
  discounts: OrderDiscount[];
  shippingName: string;
  shippingGross: number;
  // One line: the pickup point or the courier address.
  deliveryTo: string | null;
  totalGross: number;
  estimatedDispatchDays: number;
  paymentMethod: PaymentMethod;
  paymentDeadlineAt: Date | null;
  bankTransfer: BankTransferDetails | null;
  // null once the access token has expired.
  orderUrl: string | null;
};

function OrderLink({ url }: { url: string | null }) {
  if (!url) return null;
  return (
    <>
      <EmailButton href={url}>{content.orderLink}</EmailButton>
      <Muted>{content.orderLinkHint}</Muted>
    </>
  );
}

function OrderSummary({ order }: { order: OrderEmailData }) {
  const { summary } = content;
  return (
    <>
      <Subheading>{summary.heading}</Subheading>
      <Rows
        rows={order.items.map((item) => ({
          label: `${item.name} ${summary.quantity(item.quantity)}`,
          value: formatPLN(item.lineGross),
        }))}
      />
      <Divider />
      <Rows
        rows={[
          { label: summary.items, value: formatPLN(order.itemsGross) },
          ...order.discounts.map(({ label, amountGross }) => ({
            label,
            value: `−${formatPLN(amountGross)}`,
          })),
          {
            label: `${summary.shipping}: ${order.shippingName}`,
            value: order.shippingGross === 0 ? summary.free : formatPLN(order.shippingGross),
          },
          { label: summary.total, value: formatPLN(order.totalGross), strong: true },
        ]}
      />
      {order.deliveryTo && (
        <>
          <Subheading>{content.delivery.heading}</Subheading>
          <Text>
            {order.shippingName}: {order.deliveryTo}
          </Text>
        </>
      )}
    </>
  );
}

function BankTransferSection({ order }: { order: OrderEmailData }) {
  const { bankTransfer: text } = content;
  const details = order.bankTransfer;
  return (
    <>
      <Subheading>{text.heading}</Subheading>
      {details ? (
        <Rows
          rows={[
            { label: text.recipient, value: details.recipient },
            { label: text.account, value: details.accountNumber, strong: true },
            ...(details.bankName ? [{ label: text.bank, value: details.bankName }] : []),
            { label: text.title, value: bankTransferTitle(order.number), strong: true },
            { label: text.amount, value: formatPLN(order.totalGross), strong: true },
          ]}
        />
      ) : (
        <Text>{text.missing}</Text>
      )}
      {order.paymentDeadlineAt && (
        <Muted>{text.deadline(formatDateTimePL(order.paymentDeadlineAt))}</Muted>
      )}
    </>
  );
}

export function OrderPlacedEmail({ order }: { order: OrderEmailData }) {
  const isTransfer = order.paymentMethod === PaymentMethod.BANK_TRANSFER;
  return (
    <EmailLayout preview={content.placed.heading(order.number)}>
      <Heading>{content.placed.heading(order.number)}</Heading>
      <Text>{content.placed.intro(order.customerName)}</Text>
      <Text>{content.dispatch(order.estimatedDispatchDays)}</Text>
      {isTransfer ? (
        <BankTransferSection order={order} />
      ) : (
        order.paymentDeadlineAt && (
          <Muted>{content.onlinePayment(formatDateTimePL(order.paymentDeadlineAt))}</Muted>
        )
      )}
      <OrderSummary order={order} />
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

export function OrderPaidEmail({ order }: { order: OrderEmailData }) {
  return (
    <EmailLayout preview={content.paid.heading(order.number)}>
      <Heading>{content.paid.heading(order.number)}</Heading>
      <Text>{content.paid.intro}</Text>
      <Text>{content.dispatch(order.estimatedDispatchDays)}</Text>
      <OrderSummary order={order} />
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

export function OrderInProgressEmail({ order }: { order: OrderEmailData }) {
  return (
    <EmailLayout preview={content.inProgress.heading(order.number)}>
      <Heading>{content.inProgress.heading(order.number)}</Heading>
      <Text>{content.inProgress.intro}</Text>
      <Text>{content.dispatch(order.estimatedDispatchDays)}</Text>
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

export function OrderCancelledEmail({ order }: { order: OrderEmailData }) {
  return (
    <EmailLayout preview={content.cancelled.heading(order.number)}>
      <Heading>{content.cancelled.heading(order.number)}</Heading>
      <Text>{content.cancelled.intro}</Text>
      <Text>{content.cancelled.paidAnyway}</Text>
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

export type ShipmentEmailData = { trackingNumber: string | null; trackingUrl: string | null };

// Sent from stage 9, when the shipping broker hands over the parcel.
export function OrderShippedEmail({
  order,
  shipment,
}: {
  order: OrderEmailData;
  shipment: ShipmentEmailData;
}) {
  const { shipped } = content;
  return (
    <EmailLayout preview={shipped.heading(order.number)}>
      <Heading>{shipped.heading(order.number)}</Heading>
      <Text>{shipped.intro}</Text>
      {shipment.trackingNumber && (
        <Rows
          rows={[{ label: shipped.trackingNumber, value: shipment.trackingNumber, strong: true }]}
        />
      )}
      {shipment.trackingUrl && (
        <EmailButton href={shipment.trackingUrl}>{shipped.track}</EmailButton>
      )}
      {order.deliveryTo && (
        <Text>
          {order.shippingName}: {order.deliveryTo}
        </Text>
      )}
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

// "Napisz do klienta" in the admin panel, about an order or an inquiry. The admin's copy
// gets no order link, because the link opens the customer's order without signing in.
export function CustomerMessageEmail({
  heading,
  message,
  orderUrl = null,
}: {
  heading: string;
  message: string;
  orderUrl?: string | null;
}) {
  return (
    <EmailLayout preview={heading}>
      <Heading>{heading}</Heading>
      <Paragraphs text={message} />
      <OrderLink url={orderUrl} />
    </EmailLayout>
  );
}

// Money sent back. A partial refund leaves the order as it is, so the e-mail says so.
export function OrderRefundedEmail({
  order,
  refund,
}: {
  order: OrderEmailData;
  refund: { amountGross: number; whole: boolean; byTransfer: boolean };
}) {
  const { refunded } = content;
  const heading = refunded.heading(order.number, refund.whole);
  return (
    <EmailLayout preview={heading}>
      <Heading>{heading}</Heading>
      <Rows
        rows={[{ label: refunded.amount, value: formatPLN(refund.amountGross), strong: true }]}
      />
      <Text>{refund.byTransfer ? refunded.byTransfer : refunded.byOperator}</Text>
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

// The PDF is attached. The only link is the one to the order, never to the invoicing provider.
export function InvoiceEmail({
  order,
  invoice,
}: {
  order: OrderEmailData;
  invoice: { kind: InvoiceKind; number: string };
}) {
  const text = content.invoice[invoice.kind];
  const heading = text.heading(order.number);
  return (
    <EmailLayout preview={heading}>
      <Heading>{heading}</Heading>
      <Text>{text.intro(invoice.number)}</Text>
      <OrderLink url={order.orderUrl} />
    </EmailLayout>
  );
}

export function AdminNoticeEmail({ subject, body }: { subject: string; body: string }) {
  return (
    <EmailLayout preview={subject}>
      <Heading>{subject}</Heading>
      <Text>{body}</Text>
    </EmailLayout>
  );
}
