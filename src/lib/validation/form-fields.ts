import { z } from "zod";
import { adminFormContent } from "@/content/pl/admin-form";
import { readRichText } from "@/lib/rich-text/clean";
import { richTextToPlain } from "@/lib/rich-text/plain";
import { slugSchema } from "@/lib/validation/catalog";

// Fields shared by the forms of a product and a category. They take what was typed in.

const { errors } = adminFormContent;

export const maxFaqs = 20;

export const requiredText = (max: number, message: string) =>
  z.string().trim().min(1, message).max(max, errors.tooLong(max));

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, errors.tooLong(max))
    .transform((value) => value || null);

// Empty: made from the name.
export const slugField = z
  .string()
  .trim()
  .max(100, errors.tooLong(100))
  .refine((value) => value === "" || slugSchema.safeParse(value).success, errors.slug);

export const seoFields = { seoTitle: optionalText(70), seoDescription: optionalText(200) };

// The JSON of the editor, cleaned, and its plain text. Null when there is no text in it.
export const richTextField = (maxLength: number) =>
  z.unknown().transform((input, context) => {
    const { text: rich, complete } = readRichText(input);
    const plain = rich ? richTextToPlain(rich) : "";
    const refuse = (message: string) => {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    if (plain.length > maxLength) return refuse(errors.tooLong(maxLength));
    if (!complete) return refuse(errors.descriptionLimits);
    return rich && plain ? { rich, plain } : null;
  });

export const faqsField = z
  .array(
    z.object({
      question: requiredText(200, errors.question),
      answer: requiredText(2000, errors.answer),
    }),
  )
  .max(maxFaqs, errors.tooManyFaqs(maxFaqs))
  // The shop tells the questions apart by their text.
  .superRefine((faqs, context) => {
    faqs.forEach(({ question }, index) => {
      if (faqs.findIndex((faq) => faq.question === question) < index) {
        context.addIssue({
          code: "custom",
          message: errors.sameQuestion,
          path: [index, "question"],
        });
      }
    });
  });
