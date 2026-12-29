import { z } from "zod";
import { accountContent } from "@/content/pl/account";
import { checkoutValidation } from "@/content/pl/checkout";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { nipSchema, phoneSchema, postalAddressSchema } from "@/lib/validation/checkout";

// The account panel uses the checkout's field rules, so a saved address always passes the
// checkout and the other way round.

const messages = accountContent.validation;

export const recordIdSchema = z.string().trim().min(1).max(64);

export const personNameSchema = z.string().trim().min(3, messages.name).max(100, messages.name);

// An empty optional field is stored as null. null is accepted too, because the form sends its
// already parsed values and the server parses them again.
export const optionalPhoneSchema = z.union([
  z.null(),
  z.literal("").transform(() => null),
  phoneSchema,
]);

export const addressInputSchema = z.object({
  label: z
    .string()
    .trim()
    .max(40, messages.label)
    .nullable()
    .transform((value) => value || null),
  name: personNameSchema,
  phone: optionalPhoneSchema,
  address: postalAddressSchema,
  isDefault: z.boolean().default(false),
});
export type AddressInput = z.input<typeof addressInputSchema>;
export type AddressData = z.output<typeof addressInputSchema>;

export const pickupPointInputSchema = z.object({
  carrier: z.literal(ShippingCarrier.INPOST_LOCKER),
  pointId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,32}$/, checkoutValidation.pickupPoint),
});
export type PickupPointInput = z.input<typeof pickupPointInputSchema>;

export const companyInputSchema = z.object({
  nip: nipSchema,
  companyName: z
    .string()
    .trim()
    .min(2, checkoutValidation.companyName)
    .max(200, checkoutValidation.companyName),
  address: postalAddressSchema,
  isDefault: z.boolean().default(false),
});
export type CompanyInput = z.input<typeof companyInputSchema>;
export type CompanyData = z.output<typeof companyInputSchema>;

export const profileInputSchema = z.object({
  name: personNameSchema,
  phone: optionalPhoneSchema,
});
export type ProfileInput = z.input<typeof profileInputSchema>;
