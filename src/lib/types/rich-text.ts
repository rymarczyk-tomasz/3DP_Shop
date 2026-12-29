// The formatted text of a description or an article: the part of the editor's JSON the shop allows.
// It is stored and rendered as data, never as HTML.

export type RichMark =
  { type: "bold" } | { type: "italic" } | { type: "link"; attrs: { href: string } };

export type RichInline = { type: "text"; text: string; marks?: RichMark[] } | { type: "hardBreak" };

export type RichParagraph = { type: "paragraph"; content?: RichInline[] };
// Level 2 only in articles.
export type RichHeading = { type: "heading"; attrs: { level: 2 | 3 }; content?: RichInline[] };
export type RichListItem = { type: "listItem"; content: RichBlock[] };
export type RichList = { type: "bulletList" | "orderedList"; content: RichListItem[] };

// Only in articles: a photo from the shop's own storage.
export type RichImage = {
  type: "image";
  attrs: { src: string; alt: string; width: number; height: number };
};

export type RichBlock = RichParagraph | RichHeading | RichList | RichImage;

// What a text may hold. A description has one level of headings and no photos.
export type RichTextKind = "description" | "article";

export type RichText = { type: "doc"; content: RichBlock[] };
