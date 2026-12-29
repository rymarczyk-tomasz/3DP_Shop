import { slugify } from "@/lib/slug";
import type { RichBlock, RichHeading, RichImage, RichText } from "@/lib/types/rich-text";

// What the page of an article needs to know about its text.

export type OutlineItem = { id: string; text: string; level: 2 | 3 };

function* eachBlock(blocks: readonly RichBlock[]): Generator<RichBlock> {
  for (const block of blocks) {
    yield block;
    if (block.type === "bulletList" || block.type === "orderedList") {
      for (const item of block.content) yield* eachBlock(item.content);
    }
  }
}

const headingText = ({ content = [] }: RichHeading) =>
  content
    .map((node) => (node.type === "text" ? node.text : " "))
    .join("")
    .trim();

// The headings in their order, each with an address inside the page. The prefix keeps it apart
// from the ids of the page itself. The map is for <RichTextView>, which draws the same objects.
export function outlineOf({ content }: RichText): {
  items: OutlineItem[];
  ids: ReadonlyMap<RichBlock, string>;
} {
  const items: OutlineItem[] = [];
  const ids = new Map<RichBlock, string>();
  const taken = new Set<string>();
  for (const block of eachBlock(content)) {
    if (block.type !== "heading") continue;
    const text = headingText(block);
    if (!text) continue;
    const base = `sekcja-${slugify(text) || items.length + 1}`;
    let id = base;
    for (let number = 2; taken.has(id); number += 1) id = `${base}-${number}`;
    taken.add(id);
    ids.set(block, id);
    items.push({ id, text, level: block.attrs.level });
  }
  return { items, ids };
}

export function imagesOf({ content }: RichText): RichImage["attrs"][] {
  return [...eachBlock(content)].flatMap((block) => (block.type === "image" ? [block.attrs] : []));
}
