import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import type { LegalPageContent } from "@/content/pl/legal";

type ContentPageProps = { content: Pick<LegalPageContent, "title" | "sections"> };

export function ContentPage({ content }: ContentPageProps) {
  return (
    <div className="page-shell py-8">
      <PageHeading>{content.title}</PageHeading>
      <div className="mt-6 max-w-3xl space-y-6">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <SectionHeading className="mb-2">{section.heading}</SectionHeading>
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
