import { z } from "zod";
import { homeHeroFormContent } from "@/content/pl/home-hero-form";
import { isShopPath, type HomeHero } from "@/lib/settings/home-hero";
import { optionalText, requiredText, wholeOrEmpty } from "@/lib/validation/form-fields";

// The form of the first card of the home page.

const { errors } = homeHeroFormContent;

const hrefField = z.string().trim().refine(isShopPath, errors.href);
const buttonField = z.object({ label: requiredText(40, errors.label), href: hrefField });

export const homeHeroFormSchema = z
  .object({
    headline: requiredText(60, errors.headline),
    headlineAccent: optionalText(60),
    description: requiredText(300, errors.description),
    primary: buttonField,
    secondary: z
      .object({ label: z.string(), href: z.string() })
      .transform(wholeOrEmpty(buttonField)),
    // Empty: no photo.
    photoUrl: optionalText(300),
    photoAlt: optionalText(200),
  })
  .transform(({ photoUrl, photoAlt, ...texts }, context): HomeHero => {
    if (photoUrl && !photoAlt) {
      context.addIssue({ code: "custom", message: errors.alt, path: ["photoAlt"] });
      return z.NEVER;
    }
    return { ...texts, photo: photoUrl && photoAlt ? { url: photoUrl, alt: photoAlt } : null };
  });

export type HomeHeroFormInput = z.input<typeof homeHeroFormSchema>;

export const updateHomeHeroSchema = z.object({
  version: z.string().min(1).max(100),
  hero: homeHeroFormSchema,
});
