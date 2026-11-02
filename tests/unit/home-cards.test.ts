import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeCards } from "@/components/shop/HomeCards";

describe("HomeCards", () => {
  it("renders no rating card without a stored rating, as in production", () => {
    const html = renderToStaticMarkup(createElement(HomeCards, { rating: null }));

    expect(html).toContain("Potrzebujesz czegoś innego?");
    expect(html).not.toContain("Allegro");
  });

  it("names Allegro as the source of a stored rating", () => {
    const rating = { score: 4.9, count: 128 };
    const html = renderToStaticMarkup(createElement(HomeCards, { rating }));

    expect(html).toContain("128 opinii na Allegro");
    expect(html).toContain("nie dotyczy konkretnego produktu");
  });
});
