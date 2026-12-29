import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichTextView } from "@/components/shop/RichText";
import { cleanRichText, readRichText, richTextOf } from "@/lib/rich-text/clean";
import { isAllowedHref, normalizeHref } from "@/lib/rich-text/links";
import { plainToRichText, richTextToPlain } from "@/lib/rich-text/plain";

const doc = (...content: unknown[]) => ({ type: "doc", content });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const text = (value: string, ...marks: unknown[]) => ({
  type: "text",
  text: value,
  ...(marks.length > 0 ? { marks } : {}),
});
const link = (href: unknown) => ({ type: "link", attrs: { href, onclick: "alert(1)" } });

describe("links of a description", () => {
  it.each(["/kategoria/pistolety", "https://example.com/a?b=c", "mailto:sklep@example.com"])(
    "allows %s",
    (href) => expect(isAllowedHref(href)).toBe(true),
  );

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,x",
    "vbscript:x",
    "//evil.example",
    "/\\evil.example",
    "https://",
    "example.com",
    "",
  ])("refuses %j", (href) => expect(isAllowedHref(href)).toBe(false));

  it("completes an address typed without https", () => {
    expect(normalizeHref(" example.com/x ")).toBe("https://example.com/x");
    expect(normalizeHref("javascript:alert(1)")).toBeNull();
    expect(normalizeHref("nie wiem")).toBeNull();
  });
});

describe("cleanRichText", () => {
  it("keeps the allowed formatting", () => {
    const input = doc(
      { type: "heading", attrs: { level: 3 }, content: [text("Montaż")] },
      paragraph(text("Mocny", { type: "bold" }), { type: "hardBreak" }, text("magnes")),
      {
        type: "bulletList",
        content: [{ type: "listItem", content: [paragraph(text("w szafie"))] }],
      },
    );
    expect(cleanRichText(input)).toEqual(input);
  });

  it("drops unknown nodes, marks and attributes, and links that lead nowhere safe", () => {
    const cleaned = cleanRichText(
      doc(
        { type: "image", attrs: { src: "x", onerror: "alert(1)" } },
        { type: "html", content: [text("<script>")] },
        { ...paragraph(text("a", link("javascript:alert(1)"))), attrs: { style: "x" } },
        paragraph(text("b", link("https://example.com"), { type: "underline" })),
        { type: "heading", attrs: { level: 1 }, content: [text("c")] },
      ),
    );
    expect(cleaned).toEqual(
      doc(
        paragraph(text("a")),
        paragraph(text("b", { type: "link", attrs: { href: "https://example.com" } })),
        { type: "heading", attrs: { level: 3 }, content: [text("c")] },
      ),
    );
  });

  it("survives input of any shape", () => {
    let deep: unknown = paragraph(text("x"));
    for (let level = 0; level < 500; level += 1) {
      deep = { type: "bulletList", content: [{ type: "listItem", content: [deep] }] };
    }
    for (const input of [
      null,
      "x",
      1,
      [],
      {},
      { type: "doc", content: "x" },
      doc(null),
      doc(deep),
    ]) {
      expect(cleanRichText(input)).toBeNull();
    }
    expect(cleanRichText(doc({ type: "paragraph" }))).toBeNull();
  });
});

describe("plain text and formatted text", () => {
  it("writes the text of every block", () => {
    const rich = cleanRichText(
      doc(paragraph(text("Pierwszy "), text("akapit", { type: "bold" })), {
        type: "orderedList",
        content: ["raz", "dwa"].map((item) => ({
          type: "listItem",
          content: [paragraph(text(item))],
        })),
      }),
    )!;
    expect(richTextToPlain(rich)).toBe("Pierwszy akapit\n\nraz\ndwa");
  });

  it("opens an older description without losing a line", () => {
    const plain = "Pierwszy akapit.\nDruga linia.\n\nDrugi akapit.";
    expect(richTextToPlain(plainToRichText(plain))).toBe(plain);
    expect(richTextOf(null, plain)).toEqual(plainToRichText(plain));
  });
});

describe("a text over the limits", () => {
  it("is shown whole when it is an older one, and never saved in part", () => {
    const plain = Array.from({ length: 3000 }, (_, index) => `w${index}`).join("\n");
    expect(richTextToPlain(richTextOf(null, plain))).toBe(plain);
    expect(readRichText(plainToRichText(plain)).complete).toBe(false);
  });
});

describe("RichTextView", () => {
  it("escapes the text and marks foreign links", () => {
    const html = renderToStaticMarkup(
      createElement(RichTextView, {
        text: cleanRichText(
          doc(paragraph(text("<img src=x onerror=alert(1)>", link("https://example.com")))),
        )!,
      }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain('href="https://example.com" rel="noopener noreferrer"');
  });
});
