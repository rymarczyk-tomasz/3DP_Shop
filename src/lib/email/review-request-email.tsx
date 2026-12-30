import { reviewsContent } from "@/content/pl/reviews";
import { EmailButton, EmailLayout, Heading, Muted, Rows, Text } from "@/lib/email/components";
import { emailTheme } from "@/lib/email/theme";

const { email: content } = reviewsContent;

type ReviewRequestEmailProps = {
  number: number;
  products: string[];
  reviewUrl: string;
  withdrawalUrl: string;
};

export function ReviewRequestEmail({
  number,
  products,
  reviewUrl,
  withdrawalUrl,
}: ReviewRequestEmailProps) {
  return (
    <EmailLayout preview={content.preview}>
      <Heading>{content.heading}</Heading>
      <Text>{content.text(number)}</Text>
      <Rows rows={products.map((name) => ({ label: name, value: "" }))} />
      <EmailButton href={reviewUrl}>{content.button}</EmailButton>
      <Muted>{content.linkHint}</Muted>
      <Muted>
        {content.why}{" "}
        <a href={withdrawalUrl} style={{ color: emailTheme.accentText }}>
          {content.withdraw}
        </a>
      </Muted>
    </EmailLayout>
  );
}
