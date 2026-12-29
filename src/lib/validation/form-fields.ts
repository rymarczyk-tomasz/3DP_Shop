import { z } from "zod";
import { adminFormContent } from "@/content/pl/admin-form";
import { parsePLN } from "@/lib/money";
import type { DayRange } from "@/lib/pricing/day-range";
import { readRichText } from "@/lib/rich-text/clean";
import { imagesOf } from "@/lib/rich-text/outline";
import { richTextToPlain } from "@/lib/rich-text/plain";
import type { RichTextKind } from "@/lib/types/rich-text";
import { slugSchema } from "@/lib/validation/catalog";
import { warsawDayKey } from "@/lib/warsaw-day";

// Fields shared by the forms of the panel. They take what was typed in.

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

type TypedGroup = Record<string, string | Record<string, string>>;

// All of the fields of a group, such as the company, or none of them.
export const wholeOrEmpty =
  <Typed extends TypedGroup, Output>(fields: z.ZodType<Output>) =>
  (typed: Typed, context: z.RefinementCtx): Output | null => {
    const values = Object.values(typed).flatMap((value) =>
      typeof value === "string" ? value : Object.values(value),
    );
    if (values.every((value) => value.trim() === "")) return null;
    const parsed = fields.safeParse(typed);
    if (parsed.success) return parsed.data;
    for (const { message, path } of parsed.error.issues) {
      context.addIssue({ code: "custom", message, path });
    }
    return z.NEVER;
  };

const maxPriceGross = 10_000_000;

export function toGrosze(text: string): number | null {
  try {
    const gross = parsePLN(text);
    return gross > 0 && gross <= maxPriceGross ? gross : null;
  } catch {
    return null;
  }
}

export const priceField = z.string().transform((text, context) => {
  const gross = toGrosze(text);
  if (gross !== null) return gross;
  context.addIssue({ code: "custom", message: errors.price });
  return z.NEVER;
});

export const vatRates = ["23", "8", "5", "0"] as const;

export const vatRateField = z
  .string()
  .refine((rate) => (vatRates as readonly string[]).includes(rate), errors.vatRate)
  .transform(Number);

const emptyField = z
  .string()
  .trim()
  .length(0)
  .transform(() => null);

export const optionalPriceField = z.union([emptyField, priceField], { error: errors.price });

export function wholeNumber(min: number, max: number) {
  const message = errors.wholeNumber(min, max);
  return z
    .string()
    .trim()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);
}

export const optionalWholeNumber = (min: number, max: number) =>
  z.union([emptyField, wholeNumber(min, max)], { error: errors.wholeNumber(min, max) });

// Empty or a real calendar day.
const isDay = (day: string) =>
  day === "" || (day.startsWith("20") && z.iso.date().safeParse(day).success);

// The dates of a promotion. One that would be over at once is a mistake.
export function checkDays(
  { from, to }: DayRange,
  refuse: (field: keyof DayRange, message: string) => void,
): void {
  if (!isDay(from)) refuse("from", errors.day);
  if (!isDay(to)) refuse("to", errors.day);
  else if (to && from && to < from) refuse("to", errors.dayOrder);
  else if (to && to < warsawDayKey(new Date())) refuse("to", errors.dayPassed);
}

export const daysField = z
  .object({ from: z.string(), to: z.string() })
  .superRefine((days, context) => {
    checkDays(days, (field, message) =>
      context.addIssue({ code: "custom", message, path: [field] }),
    );
  });

// Empty: made from the name.
export const slugField = z
  .string()
  .trim()
  .max(100, errors.tooLong(100))
  .refine((value) => value === "" || slugSchema.safeParse(value).success, errors.slug);

export const seoFields = { seoTitle: optionalText(70), seoDescription: optionalText(200) };

// The JSON of the editor, cleaned, and its plain text. Null when there is nothing in it.
export const richTextField = (maxLength: number, kind?: RichTextKind) =>
  z.unknown().transform((input, context) => {
    const { text: rich, complete } = readRichText(input, kind);
    const plain = rich ? richTextToPlain(rich) : "";
    const refuse = (message: string) => {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    if (plain.length > maxLength) return refuse(errors.tooLong(maxLength));
    if (!complete) return refuse(errors.descriptionLimits);
    // A photo is worth keeping without a word around it.
    return rich && (plain || imagesOf(rich).length > 0) ? { rich, plain } : null;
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
