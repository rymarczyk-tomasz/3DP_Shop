import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";
import { slugSchema } from "@/lib/validation/catalog";

describe("slugify", () => {
  it.each([
    ["Uchwyt na pistolet + 2 magazynki", "uchwyt-na-pistolet-2-magazynki"],
    ["Zażółć GĘŚLĄ jaźń, Łódź", "zazolc-gesla-jazn-lodz"],
    ["  --Ø 9 mm--  ", "9-mm"],
    ["../../etc/passwd", "etc-passwd"],
    ["!!!", ""],
  ])("turns %j into %j", (text, slug) => {
    expect(slugify(text)).toBe(slug);
  });

  it("cuts a long name between two words and stays valid", () => {
    const slug = slugify("magnetyczny uchwyt ".repeat(10));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).toMatch(/(uchwyt|magnetyczny)$/);
    expect(slugSchema.safeParse(slug).success).toBe(true);
    expect(slugify("a".repeat(200))).toHaveLength(80);
  });
});
