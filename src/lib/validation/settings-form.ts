import { z } from "zod";
import { settingsFormContent } from "@/content/pl/settings-form";
import { LegalDocumentKind } from "@/generated/prisma/enums";
import { parseAccountNumber } from "@/lib/payments/bank-transfer";
import { isValidRegon } from "@/lib/settings/shop-details";
import {
  emailSchema,
  nipSchema,
  phoneSchema,
  postalAddressSchema,
} from "@/lib/validation/checkout";
import {
  optionalText,
  optionalWholeNumber,
  requiredText,
  richTextField,
} from "@/lib/validation/form-fields";

// The forms of /admin/ustawienia. They send what was typed in, and the server reads it with the
// same schemas.

const { errors } = settingsFormContent;

const empty = z
  .string()
  .trim()
  .length(0)
  .transform(() => null);

const optionalRegon = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, "") || null)
  .refine((value) => value === null || isValidRegon(value), errors.regon);

const companyFields = z.object({
  name: requiredText(200, errors.companyName),
  nip: nipSchema,
  regon: optionalRegon,
  address: postalAddressSchema,
});

const typedAddress = z.object({ street: z.string(), postalCode: z.string(), city: z.string() });

type TypedGroup = Record<string, string | z.output<typeof typedAddress>>;

// All of the fields of a group, such as the company, or none of them.
const wholeOrEmpty =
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

const companyField = z
  .object({ name: z.string(), nip: z.string(), regon: z.string(), address: typedAddress })
  .transform(wholeOrEmpty(companyFields));

const producerFields = z.object({
  name: requiredText(200, errors.producerName),
  address: postalAddressSchema,
  email: emailSchema,
});

const producerField = z
  .object({ name: z.string(), address: typedAddress, email: z.string() })
  .transform(wholeOrEmpty(producerFields));

// "4,98" or "4.98".
const scoreField = z
  .string()
  .trim()
  .regex(/^[0-5]([.,]\d{1,2})?$/, errors.score)
  .transform((value) => Number(value.replace(",", ".")))
  .refine((value) => value <= 5, errors.score);

const allegroField = z
  .object({
    score: z.union([empty, scoreField], { error: errors.score }),
    count: optionalWholeNumber(1, 9_999_999),
  })
  .transform(({ score, count }, context) => {
    if (score === null && count === null) return null;
    if (score !== null && count !== null) return { score, count };
    context.addIssue({
      code: "custom",
      message: errors.ratingPair,
      path: [score === null ? "score" : "count"],
    });
    return z.NEVER;
  });

const maxNotificationEmails = 5;

// One address in a line, or separated with commas.
const emailListField = z.string().transform((text, context) => {
  const addresses = [...new Set(text.split(/[\s,;]+/).filter(Boolean))];
  const parsed = z.array(emailSchema).max(maxNotificationEmails).safeParse(addresses);
  if (parsed.success) return parsed.data;
  context.addIssue({ code: "custom", message: errors.notificationEmails(maxNotificationEmails) });
  return z.NEVER;
});

export const settingsFormSchema = z.object({
  company: companyField,
  contactEmail: z.union([empty, emailSchema], { error: errors.email }),
  contactPhone: z.union([empty, phoneSchema], { error: errors.phone }),
  infoBarText: optionalText(80),
  producer: producerField,
  allegro: allegroField,
  notificationEmails: emailListField,
  newOrderEmails: z.boolean(),
});

export type SettingsFormInput = z.input<typeof settingsFormSchema>;
export type SettingsFormData = z.output<typeof settingsFormSchema>;

const version = z.string().min(1).max(100);

export const updateSettingsSchema = z.object({ version, settings: settingsFormSchema });

// The password and a code from the app, asked again before a change that could cost money or the
// access to the panel.
export const confirmationSchema = z.object({
  password: z.string().min(1, errors.password).max(200),
  code: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, errors.code)),
});

export type Confirmation = z.output<typeof confirmationSchema>;

export const bankAccountSchema = z.object({
  recipient: requiredText(100, errors.recipient),
  accountNumber: z.string().transform((text, context) => {
    const digits = parseAccountNumber(text);
    if (digits) return digits;
    context.addIssue({ code: "custom", message: errors.accountNumber });
    return z.NEVER;
  }),
  bankName: optionalText(60),
});

export const bankAccountFormSchema = bankAccountSchema.extend(confirmationSchema.shape);

export const updateBankAccountSchema = z.object({
  version,
  // Null removes the account.
  account: bankAccountSchema.nullable(),
  confirmation: confirmationSchema,
});

export const adminEmailFormSchema = confirmationSchema.extend({ email: emailSchema });
export const confirmAdminEmailSchema = z.object({ token: z.string().max(100) });

const maxDocumentLength = 100_000;

export const legalFormSchema = z.object({
  content: richTextField(maxDocumentLength).refine((text) => text !== null, errors.document),
});

export const saveLegalDraftSchema = z.object({
  kind: z.enum(LegalDocumentKind),
  version,
  document: legalFormSchema,
});

export const publishLegalSchema = z.object({ kind: z.enum(LegalDocumentKind), version });
