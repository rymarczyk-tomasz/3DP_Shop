import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { RichBlock, RichInline, RichMark, RichText } from "@/lib/types/rich-text";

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

function Block({ block }: { block: RichBlock }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p>
          <Inline content={block.content} />
        </p>
      );
    case "heading":
      return (
        <h3 className="pt-2 text-lg font-semibold text-text">
          <Inline content={block.content} />
        </h3>
      );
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
              <Blocks blocks={item.content} />
            </li>
          ))}
        </List>
      );
    }
  }
}

function Blocks({ blocks }: { blocks: readonly RichBlock[] }) {
  return blocks.map((block, index) => <Block key={index} block={block} />);
}

// A description, built from data that cleanRichText() let through. React escapes every text, and
// no part of it is ever inserted as HTML.
export function RichTextView({ text, className }: { text: RichText; className?: string }) {
  return (
    <div className={cn("space-y-3 wrap-anywhere text-muted", className)}>
      <Blocks blocks={text.content} />
    </div>
  );
}
