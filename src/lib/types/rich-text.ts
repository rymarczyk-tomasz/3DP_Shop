// The formatted text of a description: the part of the editor's JSON the shop allows. It is
// stored and rendered as data, never as HTML.

export type RichMark =
  { type: "bold" } | { type: "italic" } | { type: "link"; attrs: { href: string } };

export type RichInline = { type: "text"; text: string; marks?: RichMark[] } | { type: "hardBreak" };

export type RichParagraph = { type: "paragraph"; content?: RichInline[] };
export type RichHeading = { type: "heading"; attrs: { level: 3 }; content?: RichInline[] };
export type RichListItem = { type: "listItem"; content: RichBlock[] };
export type RichList = { type: "bulletList" | "orderedList"; content: RichListItem[] };

export type RichBlock = RichParagraph | RichHeading | RichList;

export type RichText = { type: "doc"; content: RichBlock[] };
