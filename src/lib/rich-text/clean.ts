import { isAllowedHref } from "@/lib/rich-text/links";
import { plainToRichText } from "@/lib/rich-text/plain";
import type {
  RichBlock,
  RichInline,
  RichListItem,
  RichMark,
  RichText,
} from "@/lib/types/rich-text";

// The allow-list of a description. The result is built anew from known nodes and attributes, so
// nothing unknown gets through, whoever wrote the input. Runs before a save and again before the
// page renders it (docs/SECURITY.md, section 4).

const maxListDepth = 3;
const maxNodes = 2000;

type Node = { [key: string]: unknown };
type Budget = { left: number };

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null;

function childrenOf(node: Node, budget: Budget): Node[] {
  if (!Array.isArray(node.content)) return [];
  const children = node.content.slice(0, Math.max(budget.left, 0)).filter(isNode);
  budget.left -= children.length;
  return children;
}

function cleanMarks(marks: unknown): RichMark[] {
  if (!Array.isArray(marks)) return [];
  const result = new Map<RichMark["type"], RichMark>();
  for (const mark of marks.filter(isNode)) {
    if (mark.type === "bold" || mark.type === "italic") result.set(mark.type, { type: mark.type });
    if (mark.type !== "link" || !isNode(mark.attrs)) continue;
    const { href } = mark.attrs;
    if (typeof href === "string" && isAllowedHref(href)) {
      result.set("link", { type: "link", attrs: { href } });
    }
  }
  return [...result.values()];
}

function cleanInline(node: Node): RichInline | null {
  if (node.type === "hardBreak") return { type: "hardBreak" };
  if (node.type !== "text" || typeof node.text !== "string" || node.text === "") return null;
  const marks = cleanMarks(node.marks);
  return { type: "text", text: node.text, ...(marks.length > 0 ? { marks } : {}) };
}

function cleanLine(node: Node, budget: Budget): { content?: RichInline[] } {
  const content = childrenOf(node, budget).flatMap((child) => cleanInline(child) ?? []);
  return content.length > 0 ? { content } : {};
}

function cleanBlocks(node: Node, budget: Budget, listDepth: number): RichBlock[] {
  return childrenOf(node, budget).flatMap((child): RichBlock[] => {
    switch (child.type) {
      case "paragraph":
        return [{ type: "paragraph", ...cleanLine(child, budget) }];
      case "heading":
        return [{ type: "heading", attrs: { level: 3 }, ...cleanLine(child, budget) }];
      case "bulletList":
      case "orderedList": {
        if (listDepth >= maxListDepth) return [];
        const content = childrenOf(child, budget)
          .filter(({ type }) => type === "listItem")
          .map((item): RichListItem => ({
            type: "listItem",
            content: cleanBlocks(item, budget, listDepth + 1),
          }))
          .filter((item) => item.content.length > 0);
        return content.length > 0 ? [{ type: child.type, content }] : [];
      }
      default:
        return [];
    }
  });
}

const isEmptyParagraph = (block: RichBlock) => block.type === "paragraph" && !block.content;

// Null when nothing is left to show.
export function cleanRichText(input: unknown): RichText | null {
  if (!isNode(input) || input.type !== "doc") return null;
  const content = cleanBlocks(input, { left: maxNodes }, 0);
  while (content.length > 0 && isEmptyParagraph(content.at(-1)!)) content.pop();
  return content.length > 0 ? { type: "doc", content } : null;
}

// The description of a stored product. One from before the editor has only its plain text.
export function richTextOf(rich: unknown, plain: string): RichText {
  return cleanRichText(rich) ?? plainToRichText(plain);
}
