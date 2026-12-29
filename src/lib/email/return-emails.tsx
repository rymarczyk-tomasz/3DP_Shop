import { returnsContent } from "@/content/pl/returns";
import { withdrawalContent } from "@/content/pl/withdrawal";
import type { ReturnType } from "@/generated/prisma/enums";
import {
  EmailButton,
  EmailLayout,
  Heading,
  Muted,
  Paragraphs,
  Rows,
  Subheading,
  Text,
} from "@/lib/email/components";
import { emailContent } from "@/content/pl/emails";
import { formatDatePL, formatDateTimePL } from "@/lib/dates";
import { db } from "@/lib/db";
import { readReturnedItems } from "@/lib/returns/eligibility";

const { email: content } = returnsContent;

export type ReturnEmailData = {
  number: number;
  orderNumber: number;
  orderedAt: Date;
  customerName: string;
  type: ReturnType;
  createdAt: Date;
  items: { name: string; quantity: number }[];
  reason: string | null;
  decisionMessage: string | null;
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
      decisionMessage: true,
      order: {
        select: {
          number: true,
          createdAt: true,
          customerName: true,
          items: { select: { id: true, name: true } },
        },
      },
    },
  });
  const names = new Map(request.order.items.map((item) => [item.id, item.name]));
  const items = readReturnedItems(request.items).map((item) => ({
    name: names.get(item.orderItemId) ?? "",
    quantity: item.quantity,
  }));
  return {
    number: request.number,
    orderNumber: request.order.number,
    orderedAt: request.order.createdAt,
    customerName: request.order.customerName,
    type: request.type,
    createdAt: request.createdAt,
    items,
    reason: request.reason,
    decisionMessage: request.decisionMessage,
    orderUrl,
  };
}

function ReturnedItems({ items }: { items: ReturnEmailData["items"] }) {
  return (
    <Rows
      rows={items.map((item) => ({
        label: item.name,
        value: emailContent.summary.quantity(item.quantity),
      }))}
    />
  );
}

// The withdrawal in the customer's own words: what the form showed before the confirmation.
function Statement({ data }: { data: ReturnEmailData }) {
  const { statement } = content;
  const { review } = withdrawalContent;
  return (
    <>
      <Subheading>{statement.heading}</Subheading>
      <Text>{review.statement}</Text>
      {/* Lines of text, not a table: the plain text version has to read as a statement too. */}
      {data.items.map((item, index) => (
        <Text key={index}>
          <strong>
            {item.name} {emailContent.summary.quantity(item.quantity)}
          </strong>
        </Text>
      ))}
      <Text>
        {review.order}: {review.orderOf(data.orderNumber, formatDatePL(data.orderedAt))}
      </Text>
      <Text>
        {review.name}: {data.customerName}
      </Text>
      <Text>
        {statement.receivedAt}: {formatDateTimePL(data.createdAt)}
      </Text>
    </>
  );
}

// The confirmation on a durable medium that the shop received the request.
export function ReturnReceivedEmail({ data }: { data: ReturnEmailData }) {
  const typeLabel = returnsContent.types[data.type];
  return (
    <EmailLayout preview={content.heading(data.number)}>
      <Heading>{content.heading(data.number)}</Heading>
      <Text>{content.intro(typeLabel, data.orderNumber, formatDateTimePL(data.createdAt))}</Text>
      {data.type === "WITHDRAWAL" ? (
        <Statement data={data} />
      ) : (
        <>
          <Subheading>{content.items}</Subheading>
          <ReturnedItems items={data.items} />
        </>
      )}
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

// The shop's decision, with the message the admin wrote: where to send the goods, or why not.
export function ReturnDecisionEmail({
  data,
  accepted,
}: {
  data: ReturnEmailData;
  accepted: boolean;
}) {
  const heading = content.decision.heading(data.number, accepted);
  return (
    <EmailLayout preview={heading}>
      <Heading>{heading}</Heading>
      <Text>{content.decision.intro(returnsContent.types[data.type], data.orderNumber)}</Text>
      <ReturnedItems items={data.items} />
      {data.decisionMessage && <Paragraphs text={data.decisionMessage} />}
      {data.orderUrl && <EmailButton href={data.orderUrl}>{emailContent.orderLink}</EmailButton>}
    </EmailLayout>
  );
}
