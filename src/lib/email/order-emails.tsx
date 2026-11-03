import { emailContent as content } from "@/content/pl/emails";
import { PaymentMethod } from "@/generated/prisma/enums";
import {
  Divider,
  EmailButton,
  EmailLayout,
  Heading,
  Muted,
  Rows,
  Subheading,
  Text,
} from "@/lib/email/components";
import { formatPLN } from "@/lib/money";
import type { BankTransferDetails } from "@/lib/payments/bank-transfer";
import { bankTransferTitle } from "@/lib/payments/bank-transfer";

export type OrderEmailData = {
  number: number;
  customerName: string;
  items: { name: string; quantity: number; lineGross: number }[];
  itemsGross: number;
  discountGross: number;
  discountCode: string | null;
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

const dateTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Warsaw",
});

export function formatEmailDate(date: Date): string {
  return dateTimeFormatter.format(date);
}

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
          ...(order.discountGross > 0
            ? [
                {
                  label: summary.discount(order.discountCode),
                  value: `−${formatPLN(order.discountGross)}`,
                },
              ]
            : []),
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
        <Muted>{text.deadline(formatEmailDate(order.paymentDeadlineAt))}</Muted>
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
          <Muted>{content.onlinePayment(formatEmailDate(order.paymentDeadlineAt))}</Muted>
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

export function AdminNoticeEmail({ subject, body }: { subject: string; body: string }) {
  return (
    <EmailLayout preview={subject}>
      <Heading>{subject}</Heading>
      <Text>{body}</Text>
    </EmailLayout>
  );
}
