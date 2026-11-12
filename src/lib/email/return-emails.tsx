import { returnsContent } from "@/content/pl/returns";
import type { ReturnType } from "@/generated/prisma/enums";
import {
  EmailButton,
  EmailLayout,
  Heading,
  Muted,
  Rows,
  Subheading,
  Text,
} from "@/lib/email/components";
import { emailContent } from "@/content/pl/emails";
import { formatDateTimePL } from "@/lib/dates";
import { db } from "@/lib/db";

const { email: content } = returnsContent;

export type ReturnEmailData = {
  number: number;
  orderNumber: number;
  type: ReturnType;
  createdAt: Date;
  items: { name: string; quantity: number }[];
  reason: string | null;
  orderUrl: string | null;
};

// Read fresh for every attempt; item names come from the order snapshot.
export async function loadReturnEmailData(
  returnRequestId: string,
  orderUrl: string | null,
): Promise<ReturnEmailData> {
  const request = await db.returnRequest.findUniqueOrThrow({
    where: { id: returnRequestId },
    select: {
      number: true,
      type: true,
      createdAt: true,
      items: true,
      reason: true,
      order: { select: { number: true, items: { select: { id: true, name: true } } } },
    },
  });
  const names = new Map(request.order.items.map((item) => [item.id, item.name]));
  const items = (request.items as { orderItemId: string; quantity: number }[]).map((item) => ({
    name: names.get(item.orderItemId) ?? "",
    quantity: item.quantity,
  }));
  return {
    number: request.number,
    orderNumber: request.order.number,
    type: request.type,
    createdAt: request.createdAt,
    items,
    reason: request.reason,
    orderUrl,
  };
}

// The confirmation on a durable medium that the shop received the request.
export function ReturnReceivedEmail({ data }: { data: ReturnEmailData }) {
  const typeLabel = returnsContent.types[data.type];
  return (
    <EmailLayout preview={content.heading(data.number)}>
      <Heading>{content.heading(data.number)}</Heading>
      <Text>{content.intro(typeLabel, data.orderNumber, formatDateTimePL(data.createdAt))}</Text>
      <Subheading>{content.items}</Subheading>
      <Rows
        rows={data.items.map((item) => ({
          label: item.name,
          value: emailContent.summary.quantity(item.quantity),
        }))}
      />
      {data.reason && (
        <>
          <Subheading>{content.reason}</Subheading>
          <Text>{data.reason}</Text>
        </>
      )}
      <Text>{content.next}</Text>
      {data.orderUrl && <EmailButton href={data.orderUrl}>{emailContent.orderLink}</EmailButton>}
      <Muted>{content.afterLinkExpires}</Muted>
    </EmailLayout>
  );
}
