import { z } from "zod";
import { homeContent } from "@/content/pl/home";
import { customOrderContent } from "@/content/pl/legal";
import { mediaKeyOf } from "@/lib/media/media-url";

// The first card of the home page, edited in /admin/ustawienia/strona-glowna. No database access.
// One row with everything, so a page never mixes two saves. Without it: the texts below.

export const homeHeroKey = "homeHero";

// The folder of the photo (src/lib/storage.ts).
export const homeMediaFolder = "home";

// Pages a customer has nothing to do with, or that are not pages.
const closedPaths = /^\/(admin|api|media|brand|dev|_next)(\/|\?|#|$)/i;

// A page of the shop. Another address, one that only looks like a path ("//example.com") and the
// panel are refused.
export function isShopPath(path: string): boolean {
  if (path.length > 300 || !/^\/(?!\/)[^\s\\\p{Cc}]*$/u.test(path)) return false;
  // As the browser reads it: "/sklep/../admin" is the panel, "/sklep/..//example.com" may leave the
  // shop. new URL() cannot fail for such a path, and Safari 17 has no URL.parse().
  const { pathname } = new URL(path, "https://shop.invalid");
  return !pathname.includes("//") && !closedPaths.test(pathname);
}

const buttonSchema = z.object({ label: z.string().min(1), href: z.string().refine(isShopPath) });

export const homeHeroSchema = z.object({
  headline: z.string().min(1),
  // The second sentence, in the accent colour.
  headlineAccent: z.string().nullable(),
  description: z.string().min(1),
  primary: buttonSchema,
  secondary: buttonSchema.nullable(),
  photo: z
    .object({ url: z.string().refine((url) => mediaKeyOf(url) !== null), alt: z.string().min(1) })
    .nullable(),
});

export type HomeHero = z.infer<typeof homeHeroSchema>;

const { hero } = homeContent;

export const defaultHomeHero: HomeHero = {
  headline: hero.headline,
  headlineAccent: hero.headlineAccent,
  description: hero.description,
  primary: { label: hero.primaryAction, href: hero.primaryHref },
  secondary: { label: hero.secondaryAction, href: customOrderContent.path },
  photo: null,
};
