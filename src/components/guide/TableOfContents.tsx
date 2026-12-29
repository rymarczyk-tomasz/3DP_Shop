import { Card } from "@/components/ui/Card";
import { LabelHeading } from "@/components/ui/Heading";
import { guideContent } from "@/content/pl/guide";
import { cn } from "@/lib/cn";
import type { OutlineItem } from "@/lib/rich-text/outline";

const { contents } = guideContent.article;

// The headings of an article as links to them.
export function TableOfContents({ items }: { items: readonly OutlineItem[] }) {
  return (
    <Card className="px-6 py-5">
      <nav aria-labelledby="spis-tresci">
        <LabelHeading id="spis-tresci" className="mb-1">
          {contents}
        </LabelHeading>
        <ol>
          {items.map(({ id, text, level }) => (
            <li key={id} className={cn(level === 3 && "pl-4")}>
              <a
                href={`#${id}`}
                className="inline-flex min-h-tap items-center py-1 wrap-anywhere text-accent-text underline"
              >
                {text}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </Card>
  );
}
