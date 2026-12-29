import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { SectionHeading } from "@/components/ui/Heading";
import { catalogContent } from "@/content/pl/catalog";
import type { ProducerDetails } from "@/lib/settings/shop-details";

const { safety: content } = catalogContent.product;

function SafetyBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </div>
  );
}

type ProductSafetyProps = {
  producer: ProducerDetails | null;
  warnings: string | null;
  info: string | null;
};

// What GPSR wants next to a product: the producer, the warnings and how to use it safely. Only what
// the owner entered; with nothing to say there is no section.
export function ProductSafety({ producer, warnings, info }: ProductSafetyProps) {
  if (!producer && !warnings && !info) return null;
  return (
    <Card className="mt-4 space-y-4">
      <SectionHeading>{content.heading}</SectionHeading>
      {warnings && (
        <SafetyBlock title={content.warnings}>
          <p className="wrap-anywhere whitespace-pre-line">{warnings}</p>
        </SafetyBlock>
      )}
      {info && (
        <SafetyBlock title={content.info}>
          <p className="wrap-anywhere whitespace-pre-line text-muted">{info}</p>
        </SafetyBlock>
      )}
      {producer && (
        <SafetyBlock title={content.producer}>
          <address className="wrap-anywhere text-muted not-italic">
            {producer.name}
            <br />
            {producer.street}, {producer.postalCode} {producer.city}
            <br />
            <a
              href={`mailto:${producer.email}`}
              className="inline-flex min-h-tap items-center underline"
            >
              {producer.email}
            </a>
          </address>
        </SafetyBlock>
      )}
    </Card>
  );
}
