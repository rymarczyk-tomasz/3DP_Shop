import { imagesOf } from "@/lib/rich-text/outline";
import type { RichText } from "@/lib/types/rich-text";

// Whether an article can go public. A draft marks what the owner still has to settle, a legal fact
// above all, with "TODO(owner): …", and no such note may ever reach a customer.

type ArticleTexts = {
  name: string;
  lead: string;
  body: { rich: RichText; plain: string } | null;
  coverAlt: string | null;
  author: string;
  topics: readonly string[];
  seoTitle: string | null;
  seoDescription: string | null;
};

const hasNote = (text: string | null) => text !== null && /\bTODO\b/i.test(text);

export type ReadinessGap = { field: keyof ArticleTexts; reason: "empty" | "note" };

export function readinessGaps({ body, topics, ...texts }: ArticleTexts): ReadinessGap[] {
  const fields = Object.keys(texts) as (keyof typeof texts)[];
  const gaps = fields
    .filter((field) => hasNote(texts[field]))
    .map((field): ReadinessGap => ({ field, reason: "note" }));
  if (topics.some(hasNote)) gaps.push({ field: "topics", reason: "note" });
  if (!body?.plain) gaps.push({ field: "body", reason: "empty" });
  else if (hasNote(body.plain) || imagesOf(body.rich).some(({ alt }) => hasNote(alt))) {
    gaps.push({ field: "body", reason: "note" });
  }
  return gaps;
}
