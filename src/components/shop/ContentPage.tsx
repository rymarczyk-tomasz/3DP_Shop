import type { ReactNode } from "react";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import type { LegalPageContent } from "@/content/pl/legal";
import { publicSections } from "@/lib/legal/documents";
import { templateFacts } from "@/lib/legal/pages";

type ContentPageProps = {
  content: Pick<LegalPageContent, "title" | "sections">;
  // Below the sections, for example a link.
  children?: ReactNode;
};

export function ContentShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page-shell py-8">
      <PageHeading>{title}</PageHeading>
      <div className="mt-6 max-w-3xl space-y-6">{children}</div>
    </div>
  );
}

// A page from src/content/pl/legal.ts with the details from the store settings.
export async function ContentPage({ content, children }: ContentPageProps) {
  const sections = publicSections(content.sections, await templateFacts());
  return (
    <ContentShell title={content.title}>
      {sections.map(({ heading, paragraphs }) => (
        <section key={heading} className="space-y-2">
          <SectionHeading>{heading}</SectionHeading>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="wrap-anywhere text-muted">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
      {children}
    </ContentShell>
  );
}
