import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { SectionHeading } from "@/components/ui/Heading";
import { cn } from "@/lib/cn";
import type { RichBlock, RichHeading, RichInline, RichMark, RichText } from "@/lib/types/rich-text";

function Marked({ mark, children }: { mark: RichMark; children: ReactNode }) {
  switch (mark.type) {
    case "bold":
      return <strong className="font-semibold text-text">{children}</strong>;
    case "italic":
      return <em>{children}</em>;
    case "link": {
      const { href } = mark.attrs;
      const className = "text-accent-text underline";
      return href.startsWith("/") ? (
        <Link href={href} className={className}>
          {children}
        </Link>
      ) : (
        <a href={href} rel="noopener noreferrer" className={className}>
          {children}
        </a>
      );
    }
  }
}

function Inline({ content = [] }: { content?: readonly RichInline[] }) {
  return content.map((node, index) =>
    node.type === "hardBreak" ? (
      <br key={index} />
    ) : (
      <Fragment key={index}>
        {(node.marks ?? []).reduce<ReactNode>(
          (text, mark) => (
            <Marked mark={mark}>{text}</Marked>
          ),
          node.text,
        )}
      </Fragment>
    ),
  );
}

type View = {
  // The highest headings are h2 whatever their saved level: the text has only the h1 above it.
  topHeading?: boolean;
  // The addresses of the headings, from outlineOf().
  headingIds?: ReadonlyMap<RichBlock, string>;
};

function Heading({ block, view }: { block: RichHeading; view: View }) {
  const id = view.headingIds?.get(block);
  const text = <Inline content={block.content} />;
  // An h3 below an h2 of the same text, or below the heading of the section around it.
  return block.attrs.level === 2 || view.topHeading ? (
    <SectionHeading id={id} className="pt-4 text-text">
      {text}
    </SectionHeading>
  ) : (
    <h3 id={id} className="pt-2 text-lg font-semibold text-text">
      {text}
    </h3>
  );
}

function Block({ block, view }: { block: RichBlock; view: View }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p>
          <Inline content={block.content} />
        </p>
      );
    case "heading":
      return <Heading block={block} view={view} />;
    case "image": {
      const { src, alt, width, height } = block.attrs;
      return (
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes="(min-width: 768px) 48rem, 100vw"
          className="h-auto w-full rounded-card"
        />
      );
    }
    default: {
      const List = block.type === "orderedList" ? "ol" : "ul";
      return (
        <List
          className={cn(
            "space-y-1 pl-6",
            block.type === "orderedList" ? "list-decimal" : "list-disc",
          )}
        >
          {block.content.map((item, index) => (
            <li key={index}>
              <Blocks blocks={item.content} view={view} />
            </li>
          ))}
        </List>
      );
    }
  }
}

function Blocks({ blocks, view }: { blocks: readonly RichBlock[]; view: View }) {
  return blocks.map((block, index) => <Block key={index} block={block} view={view} />);
}

type RichTextViewProps = View & { text: RichText; className?: string };

// A description or an article, built from data that cleanRichText() let through. React escapes
// every text, and no part of it is ever inserted as HTML.
export function RichTextView({ text, className, ...view }: RichTextViewProps) {
  return (
    <div className={cn("space-y-3 wrap-anywhere text-muted", className)}>
      <Blocks blocks={text.content} view={view} />
    </div>
  );
}
