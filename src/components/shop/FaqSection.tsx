import { SectionHeading } from "@/components/ui/Heading";
import type { FaqEntry } from "@/lib/types/catalog";

type FaqSectionProps = { heading: string; faqs: readonly FaqEntry[] };

export function FaqSection({ heading, faqs }: FaqSectionProps) {
  if (faqs.length === 0) {
    return null;
  }

  return (
    <section id="faq" className="mt-12">
      <SectionHeading size="page" className="mb-4">
        {heading}
      </SectionHeading>
      <div className="space-y-3">
        {faqs.map((faq) => (
          <details key={faq.question} className="rounded-option bg-surface px-4">
            <summary className="flex min-h-tap cursor-pointer items-center font-semibold">
              {faq.question}
            </summary>
            <p className="pb-4 whitespace-pre-line text-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
