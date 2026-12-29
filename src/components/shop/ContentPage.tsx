import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/shop/Breadcrumbs";
import { PageHeading, SectionHeading } from "@/components/ui/Heading";
import type { LegalPageContent } from "@/content/pl/legal";
import { publicSections } from "@/lib/legal/documents";
import { templateFacts } from "@/lib/legal/pages";

type ContentPageProps = {
  content: Pick<LegalPageContent, "path" | "title" | "sections">;
  // Below the sections, for example a link.
  children?: ReactNode;
};

type ContentShellProps = { path: string; title: string; children: ReactNode };

export function ContentShell({ path, title, children }: ContentShellProps) {
  return (
    <div className="page-shell py-6">
      <Breadcrumbs items={[{ name: title, path }]} />
      <PageHeading>{title}</PageHeading>
      <div className="mt-6 max-w-3xl space-y-6">{children}</div>
    </div>
  );
}

// A page from src/content/pl/legal.ts with the details from the store settings.
export async function ContentPage({ content, children }: ContentPageProps) {
  const sections = publicSections(content.sections, await templateFacts());
  return (
    <ContentShell path={content.path} title={content.title}>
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
