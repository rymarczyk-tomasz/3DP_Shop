import { describe, expect, it } from "vitest";
import { productFormContent } from "@/content/pl/product-form";
import { maxPhotos, productFormSchema, type ProductFormInput } from "@/lib/validation/product-form";
import { productInput } from "../helpers/product-form";

const { errors } = productFormContent;

function problemsOf(changes: Partial<ProductFormInput>): Record<string, string> {
  const result = productFormSchema.safeParse(productInput(changes));
  return Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
  );
}

const photo = (index: number, alt = "Uchwyt") => ({ url: `/media/products/${index}.webp`, alt });
const sale = (changes: Partial<ProductFormInput["sale"]>) => ({
  sale: { enabled: true, price: "49,99", from: "", to: "", ...changes },
});

describe("product form", () => {
  it("reads what was typed in", () => {
    const product = productFormSchema.parse(
      productInput({ price: "1 059,9", weightGrams: " 120 ", badge: "NEW", color: " Czarny " }),
    );
    expect(product).toMatchObject({
      price: 105_990,
      vatRate: 23,
      weightGrams: 120,
      badge: "NEW",
      color: "Czarny",
      material: null,
      sale: null,
      leadTimeDays: null,
      description: { plain: "Opis uchwytu." },
    });
  });

  it("keeps the lines of the safety texts, and an empty one as nothing", () => {
    const safetyWarnings = "Pierwsze ostrzeżenie.\nDrugie ostrzeżenie.";
    expect(
      productFormSchema.parse(productInput({ safetyWarnings, safetyInfo: "  " })),
    ).toMatchObject({ safetyWarnings, safetyInfo: null });
    expect(problemsOf({ safetyInfo: "a".repeat(2001) })).toHaveProperty("safetyInfo");
  });

  it.each(["", "0", "abc", "-5", "59,999", "99999999999"])("refuses the price %j", (price) => {
    expect(problemsOf({ price })).toEqual({ price: errors.price });
  });

  it.each(["Uchwyt", "uchwyt pistolet", "-uchwyt", "../koszyk", "uchwyt/2", "żółty"])(
    "refuses the address %j",
    (slug) => expect(problemsOf({ slug })).toEqual({ slug: errors.slug }),
  );

  it("needs a description with text", () => {
    for (const description of [null, "x", { type: "doc", content: [{ type: "paragraph" }] }]) {
      expect(problemsOf({ description })).toEqual({ description: errors.description });
    }
  });

  it("refuses a description it would have to cut", () => {
    const text = (value: string) => ({
      type: "paragraph",
      content: [{ type: "text", text: value }],
    });
    const nested = (levels: number): object => ({
      type: "bulletList",
      content: [
        { type: "listItem", content: [text("a"), ...(levels > 1 ? [nested(levels - 1)] : [])] },
      ],
    });
    const list = (levels: number) => ({ type: "doc", content: [nested(levels), text("b")] });
    expect(problemsOf({ description: list(3) })).toEqual({});
    const limits = { description: errors.descriptionLimits };
    expect(problemsOf({ description: list(4) })).toEqual(limits);
    const long = { type: "doc", content: Array.from({ length: 3000 }, () => text("a")) };
    expect(problemsOf({ description: long })).toEqual(limits);
  });

  it("needs the days for a product made to order only", () => {
    const made = { availability: "MADE_TO_ORDER" } as const;
    expect(problemsOf(made)).toEqual({ leadTimeDays: errors.leadTime });
    expect(problemsOf({ ...made, leadTimeDays: "91" })).toHaveProperty("leadTimeDays");
    expect(problemsOf({ ...made, leadTimeDays: "7" })).toEqual({});
    // The field is not on the screen then, so it cannot block the save.
    expect(problemsOf({ leadTimeDays: "abc".repeat(20) })).toEqual({});
  });

  it("checks a promotion only while it is on", () => {
    expect(
      problemsOf(sale({ enabled: false, price: "x".repeat(50), from: "2026-02-31", to: "x" })),
    ).toEqual({});
    expect(problemsOf(sale({ price: "59,99" }))).toEqual({ "sale.price": errors.saleNotLower });
    expect(problemsOf(sale({ from: "2099-02-02", to: "2099-02-01" }))).toEqual({
      "sale.to": errors.dayOrder,
    });
    expect(problemsOf(sale({ to: "2020-01-01" }))).toEqual({ "sale.to": errors.dayPassed });
    expect(problemsOf(sale({ from: "2099-02-30" }))).toEqual({ "sale.from": errors.day });
    expect(problemsOf(sale({ from: "2099-02-01", to: "2099-02-01" }))).toEqual({});
  });

  it("needs a description of every photo and limits their number", () => {
    expect(problemsOf({ photos: [photo(1), photo(2, " ")] })).toEqual({
      "photos.1.alt": errors.alt,
    });
    expect(problemsOf({ photos: [photo(1), photo(1)] })).toEqual({ photos: errors.samePhoto });
    const many = Array.from({ length: maxPhotos + 1 }, (_, index) => photo(index));
    expect(problemsOf({ photos: many })).toEqual({ photos: errors.tooManyPhotos(maxPhotos) });
  });

  it("refuses two equal questions", () => {
    const faq = { question: "Czy pasuje?", answer: "Tak." };
    expect(problemsOf({ faqs: [faq, faq] })).toEqual({ "faqs.1.question": errors.sameQuestion });
  });

  it("refuses values outside the lists", () => {
    for (const changes of [{ vatRate: "19" }, { badge: "SALE" }, { status: "DELETED" }]) {
      expect(productFormSchema.safeParse({ ...productInput(), ...changes }).success).toBe(false);
    }
  });
});
