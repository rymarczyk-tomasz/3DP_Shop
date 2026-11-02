import type { LegalPageContent } from "@/content/pl/legal";

type ContentPageProps = { content: Pick<LegalPageContent, "title" | "sections"> };

export function ContentPage({ content }: ContentPageProps) {
  return (
    <div className="page-shell py-8">
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.title}</h1>
      <div className="mt-6 max-w-3xl space-y-6">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="mb-2 font-display text-[28px] uppercase">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-muted">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
