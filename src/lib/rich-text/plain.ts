import type { RichBlock, RichInline, RichText } from "@/lib/types/rich-text";

// The text of one paragraph or heading.
export const lineText = (content: readonly RichInline[] = [], lineBreak = "\n") =>
  content.map((node) => (node.type === "text" ? node.text : lineBreak)).join("");

function blockText(block: RichBlock): string {
  if (block.type === "paragraph" || block.type === "heading") return lineText(block.content);
  if (block.type === "image") return "";
  return block.content.map((item) => item.content.map(blockText).join("\n")).join("\n");
}

// The text alone, without the photos, for the search, the metadata and JSON-LD.
export function richTextToPlain({ content }: RichText): string {
  return content
    .map(blockText)
    .filter((text) => text.trim() !== "")
    .join("\n\n")
    .trim();
}

// A description from before the editor: an empty line starts a paragraph.
export function plainToRichText(text: string): RichText {
  const paragraphs = text.trim().split(/\r?\n\s*\n/);
  return {
    type: "doc",
    content: paragraphs.map((paragraph) => {
      const content = paragraph
        .split(/\r?\n/)
        .flatMap((line, index): RichInline[] => [
          ...(index > 0 ? [{ type: "hardBreak" } as const] : []),
          ...(line === "" ? [] : [{ type: "text", text: line } as const]),
        ]);
      return { type: "paragraph", ...(content.length > 0 ? { content } : {}) };
    }),
  };
}
