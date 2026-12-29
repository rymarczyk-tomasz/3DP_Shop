import type { RichBlock } from "@/lib/types/rich-text";
import type { ArticleFormInput } from "@/lib/validation/article-form";

const content = (text: string) => [{ type: "text" as const, text }];

export const articleBody = (...blocks: RichBlock[]) => ({ type: "doc" as const, content: blocks });
export const paragraph = (text: string): RichBlock => ({
  type: "paragraph",
  content: content(text),
});
export const heading = (level: 2 | 3, text: string): RichBlock => ({
  type: "heading",
  attrs: { level },
  content: content(text),
});
export const photo = (src: string, alt = "Szafa"): RichBlock => ({
  type: "image",
  attrs: { src, alt, width: 40, height: 30 },
});

// An article the form accepts, as typed in, ready to be published.
export const articleInput = (changes: Partial<ArticleFormInput> = {}): ArticleFormInput => ({
  name: "Artykuł testowy",
  slug: "",
  lead: "Krótki wstęp.",
  body: articleBody(heading(2, "Początek"), paragraph("Treść artykułu.")),
  coverUrl: "",
  coverAlt: "",
  author: "3DP",
  topics: "",
  productIds: [],
  published: false,
  seoTitle: "",
  seoDescription: "",
  ...changes,
});
