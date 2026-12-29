import { Fragment, type ReactNode } from "react";
import { Text } from "@/lib/email/components";
import { emailTheme as theme } from "@/lib/email/theme";
import { absoluteUrl } from "@/lib/seo/site";
import type { RichBlock, RichInline, RichMark, RichText } from "@/lib/types/rich-text";

// The e-mail version of src/components/shop/RichText.tsx: inline styles, and full addresses, since
// a message has no site of its own. Only for text that readRichText() let through.

function Marked({ mark, children }: { mark: RichMark; children: ReactNode }) {
  switch (mark.type) {
    case "bold":
      return <strong>{children}</strong>;
    case "italic":
      return <em>{children}</em>;
    case "link": {
      const { href } = mark.attrs;
      return (
        <a
          href={href.startsWith("/") ? absoluteUrl(href) : href}
          style={{ color: theme.accentText }}
        >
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
        <Text>
          <Inline content={block.content} />
        </Text>
      );
    case "heading":
      return (
        <h3 style={{ margin: "16px 0 8px", fontSize: 16, fontWeight: 700 }}>
          <Inline content={block.content} />
        </h3>
      );
    // Only articles have photos.
    case "image":
      return null;
    default: {
      const List = block.type === "orderedList" ? "ol" : "ul";
      return (
        <List style={{ margin: "0 0 12px", paddingLeft: 24 }}>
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

export function EmailRichText({ text }: { text: RichText }) {
  return <Blocks blocks={text.content} />;
}
