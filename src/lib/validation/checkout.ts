import { z } from "zod";
import { checkoutValidation as messages } from "@/content/pl/checkout";
import { PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";

const nipWeights = [6, 5, 7, 2, 3, 4, 5, 6, 7];

// Polish NIP: ten digits, the last one a weighted checksum modulo 11.
export function isValidNip(nip: string): boolean {
  if (!/^\d{10}$/.test(nip)) {
    return false;
  }
  const digits = [...nip].map(Number);
  const checksum = nipWeights.reduce((sum, weight, index) => sum + weight * digits[index]!, 0) % 11;
  return checksum !== 10 && checksum === digits[9];
}

// Accepts "PL 123-456-32-18" and similar, stores the bare digits.
export const nipSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/^PL/i, "").replace(/[\s-]/g, ""))
  .refine(isValidNip, messages.nip);

// Mobile or landline, with or without +48. Stored as nine digits, the form couriers expect.
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/[\s()-]/g, "").replace(/^(\+48|0048)/, ""))
  .refine((value) => /^[1-9]\d{8}$/.test(value), messages.phone);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, messages.email)
  .pipe(z.email(messages.email));

const text = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

export const postalAddressSchema = z.object({
  street: text(2, 100, messages.street),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{2}-\d{3}$/, messages.postalCode),
  city: text(2, 60, messages.city),
});

const courierCarriers = [ShippingCarrier.INPOST_COURIER, ShippingCarrier.DPD] as const;

export const pickupPointIdSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{3,32}$/, messages.pickupPoint);

export const checkoutShippingSchema = z.discriminatedUnion("carrier", [
  z.object({
    carrier: z.literal(ShippingCarrier.INPOST_LOCKER),
    pickupPointId: pickupPointIdSchema,
  }),
  z.object({
    carrier: z.enum(courierCarriers),
    address: postalAddressSchema,
  }),
]);

// Cash on delivery is off at launch, so it is not accepted here.
export const checkoutPaymentSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal(PaymentMethod.ONLINE) }),
  z.object({
    method: z.literal(PaymentMethod.BLIK),
    blikCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, messages.blikCode),
  }),
  z.object({ method: z.literal(PaymentMethod.BANK_TRANSFER) }),
]);

// The company an invoice is for, the same at checkout, in the account and in the panel.
export const companyDetailsSchema = z.object({
  nip: nipSchema,
  companyName: text(2, 200, messages.companyName),
  address: postalAddressSchema,
});

export type CompanyDetailsInput = z.input<typeof companyDetailsSchema>;
export type CompanyDetails = z.output<typeof companyDetailsSchema>;

export const checkoutInvoiceSchema = z.discriminatedUnion("wantsInvoice", [
  z.object({ wantsInvoice: z.literal(false) }),
  companyDetailsSchema.extend({ wantsInvoice: z.literal(true) }),
]);

// The versions of the terms and the privacy policy behind the links next to the consent.
export const seenVersionsSchema = z.object({
  terms: z.string().max(40),
  privacy: z.string().max(40),
});

export const checkoutContactSchema = z.object({
  name: z.string().trim().min(3, messages.nameRequired).max(100, messages.nameTooLong),
  email: emailSchema,
  phone: phoneSchema,
});

export const checkoutSchema = z.object({
  contact: checkoutContactSchema,
  shipping: checkoutShippingSchema,
  payment: checkoutPaymentSchema,
  invoice: checkoutInvoiceSchema,
  consents: z.object({
    // Booleans, so the form can start unticked; only true passes.
    terms: z.boolean().refine((value) => value, messages.termsRequired),
    privacy: z.boolean().refine((value) => value, messages.privacyRequired),
    newsletter: z.boolean().default(false),
    reviewRequest: z.boolean().default(false),
  }),
  // "Zapisz adres / paczkomat / dane firmy" for a signed-in customer; ignored for a guest.
  save: z
    .object({
      address: z.boolean().default(false),
      pickupPoint: z.boolean().default(false),
      company: z.boolean().default(false),
    })
    .default({ address: false, pickupPoint: false, company: false }),
  // What the customer saw next to "Zamawiam i płacę": the amount and the number of pieces.
  // Compared with the cart in the database, never used as an amount. With them the versions of the
  // terms and the privacy policy behind the links.
  shown: z
    .object({
      totalGross: z.number().int().min(0),
      pieces: z.number().int().min(0),
      legal: seenVersionsSchema.optional(),
    })
    .optional(),
});

// What the browser has to send: without the versions nobody would know what was accepted.
export const placeOrderSchema = checkoutSchema.refine(({ shown }) => shown?.legal !== undefined);

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;
