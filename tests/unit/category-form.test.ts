import { describe, expect, it } from "vitest";
import { adminCategoriesContent } from "@/content/pl/admin-categories";
import { categoryFormContent } from "@/content/pl/category-form";
import { categoryFormSchema, type CategoryFormInput } from "@/lib/validation/category-form";
import { categoryInput } from "../helpers/category-form";

const { errors } = categoryFormContent;

function problemsOf(changes: Partial<CategoryFormInput>): Record<string, string> {
  const result = categoryFormSchema.safeParse(categoryInput(changes));
  return Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
  );
}

const paragraph = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

describe("category form", () => {
  it("needs only a name and keeps empty fields empty", () => {
    expect(categoryFormSchema.parse(categoryInput({ name: " Latarki " }))).toEqual({
      name: "Latarki",
      slug: "",
      tileSubtitle: null,
      description: null,
      longDescription: null,
      imageUrl: null,
      faqs: [],
      showInNav: true,
      showOnHome: true,
      seoTitle: null,
      seoDescription: null,
    });
    expect(problemsOf({ name: " " })).toEqual({ name: errors.name });
  });

  it("reads the formatted description with its plain text", () => {
    const { longDescription } = categoryFormSchema.parse(
      categoryInput({ longDescription: paragraph("Więcej o latarkach.") }),
    );
    expect(longDescription).toEqual({
      rich: paragraph("Więcej o latarkach."),
      plain: "Więcej o latarkach.",
    });
    // An editor that was opened and left empty.
    expect(
      problemsOf({ longDescription: { type: "doc", content: [{ type: "paragraph" }] } }),
    ).toEqual({});
    expect(problemsOf({ longDescription: paragraph("a".repeat(10_001)) })).toEqual({
      longDescription: errors.tooLong(10_000),
    });
  });

  it("refuses a wrong address, a long name and two equal questions", () => {
    const faq = { question: "Jak?", answer: "Tak." };
    expect(problemsOf({ slug: "Latarki 2" })).toEqual({ slug: errors.slug });
    expect(problemsOf({ name: "a".repeat(61) })).toEqual({ name: errors.tooLong(60) });
    expect(problemsOf({ faqs: [faq, faq] })).toEqual({ "faqs.1.question": errors.sameQuestion });
  });
});

describe("the notice about the menu", () => {
  const { menuNotice, menuPreview } = adminCategoriesContent;

  it("says where the categories fold, and nothing when they fit", () => {
    expect(menuNotice({ header: false, drawer: false })).toBeNull();
    expect(menuPreview({ header: false, drawer: false })).toBeNull();
    expect(menuNotice({ header: true, drawer: false })).toContain("na komputerze, więc");
    expect(menuNotice({ header: false, drawer: true })).toContain("na telefonie, więc");
    expect(menuNotice({ header: true, drawer: true })).toContain("ani na telefonie");
    expect(menuPreview({ header: true, drawer: true })).toContain("na komputerze i na telefonie");
  });
});
