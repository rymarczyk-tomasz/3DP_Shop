import type { FaqEntry } from "@/lib/types/catalog";

type FaqSectionProps = { heading: string; faqs: readonly FaqEntry[] };

export function FaqSection({ heading, faqs }: FaqSectionProps) {
  if (faqs.length === 0) {
    return null;
  }

  return (
    <section id="faq" className="mt-12">
      <h2 className="mb-4 font-display text-[28px] uppercase md:text-4xl">{heading}</h2>
      <div className="space-y-3">
        {faqs.map((faq) => (
          <details key={faq.question} className="rounded-option bg-surface px-4">
            <summary className="flex min-h-tap cursor-pointer items-center font-semibold">
              {faq.question}
            </summary>
            <p className="pb-4 text-muted">{faq.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
