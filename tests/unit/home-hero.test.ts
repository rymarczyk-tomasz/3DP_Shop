import { describe, expect, it } from "vitest";
import { defaultHomeHero, homeHeroSchema, isShopPath } from "@/lib/settings/home-hero";
import { homeHeroFormSchema } from "@/lib/validation/home-hero-form";
import { homeHeroInput } from "../helpers/home-hero-form";

const photoUrl = `/media/home/${"a".repeat(32)}.webp`;
const pathsOf = (input: unknown) =>
  homeHeroFormSchema.safeParse(input).error?.issues.map(({ path }) => path.join("."));

describe("isShopPath", () => {
  it.each([
    "/",
    "/sklep",
    "/sklep?sort=cena-rosnaco",
    "/kategoria/organizery#pytania",
    "/administracja",
  ])("takes %s", (path) => expect(isShopPath(path)).toBe(true));

  it.each([
    "",
    "sklep",
    "//example.com",
    "/\\example.com",
    "https://example.com",
    "javascript:alert(1)",
    "/dwa słowa",
    "/\nsklep",
    "/admin",
    "/admin/produkty",
    "/ADMIN",
    "/admin?next=/",
    "/sklep/../admin",
    "/sklep/%2e%2e/admin",
    "/sklep/..//admin",
    "/sklep/..//example.com",
    "/api/cart",
    "/media/home/x.webp",
    `/${"a".repeat(300)}`,
  ])("refuses %j", (path) => expect(isShopPath(path)).toBe(false));
});

describe("homeHeroFormSchema", () => {
  it("reads what was typed in", () => {
    expect(
      homeHeroFormSchema.parse(
        homeHeroInput({
          headlineAccent: " Druga część. ",
          secondary: { label: "Napisz", href: " /na-zamowienie " },
          photoUrl,
          photoAlt: "Pistolet w uchwycie",
        }),
      ),
    ).toEqual({
      headline: "Nowe hasło.",
      headlineAccent: "Druga część.",
      description: "Tekst pod hasłem.",
      primary: { label: "Zobacz", href: "/kategoria/organizery" },
      secondary: { label: "Napisz", href: "/na-zamowienie" },
      photo: { url: photoUrl, alt: "Pistolet w uchwycie" },
    });
  });

  it("leaves out the second button and the photo when they are empty", () => {
    expect(homeHeroFormSchema.parse(homeHeroInput({ photoAlt: "Sam opis" }))).toMatchObject({
      headlineAccent: null,
      secondary: null,
      photo: null,
    });
  });

  it("says which field is wrong", () => {
    expect(pathsOf(homeHeroInput({ headline: " ", description: "" }))).toEqual([
      "headline",
      "description",
    ]);
    expect(pathsOf(homeHeroInput({ primary: { label: "", href: "//example.com" } }))).toEqual([
      "primary.label",
      "primary.href",
    ]);
    expect(pathsOf(homeHeroInput({ secondary: { label: "Napisz", href: "" } }))).toEqual([
      "secondary.href",
    ]);
    expect(pathsOf(homeHeroInput({ photoUrl }))).toEqual(["photoAlt"]);
  });
});

it("keeps the default card within the rules of a saved one", () => {
  expect(homeHeroSchema.parse(defaultHomeHero)).toEqual(defaultHomeHero);
});
