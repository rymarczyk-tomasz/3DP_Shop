import { z } from "zod";
import { shippingFormContent } from "@/content/pl/shipping-form";
import { checkoutValidation } from "@/content/pl/checkout";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { parsePLN } from "@/lib/money";
import { paymentSwitchesSchema } from "@/lib/payments/payment-methods";
import { emailSchema, phoneSchema, postalAddressSchema } from "@/lib/validation/checkout";
import {
  optionalPriceField,
  optionalText,
  requiredText,
  vatRateField,
} from "@/lib/validation/form-fields";

// The forms of /admin/wysylka. They send what was typed in, and the server reads it with the same
// schemas.

const { errors } = shippingFormContent;

const maxShippingGross = 100_000;

// Unlike the price of a product it may be zero.
function toShippingGrosze(text: string): number | null {
  try {
    const gross = parsePLN(text);
    return gross <= maxShippingGross ? gross : null;
  } catch {
    return null;
  }
}

const methodField = z
  .object({
    carrier: z.enum(ShippingCarrier),
    name: requiredText(60, errors.name),
    description: optionalText(120),
    price: z.string().trim(),
    vatRate: vatRateField,
    active: z.boolean(),
  })
  .transform(({ price, ...method }, context) => {
    // Without a price the method is not set up yet, so customers cannot have it.
    if (price === "" && !method.active) return { ...method, priceGross: null };
    const priceGross = toShippingGrosze(price);
    if (priceGross !== null) return { ...method, priceGross };
    context.addIssue({ code: "custom", message: errors.price, path: ["price"] });
    return z.NEVER;
  });

const carriers = Object.values(ShippingCarrier);

export const shippingFormSchema = z.object({
  // Every carrier once, in the order of the checkout.
  methods: z
    .array(methodField)
    .length(carriers.length)
    .refine(
      (methods) => new Set(methods.map((method) => method?.carrier)).size === carriers.length,
    ),
  freeShippingThreshold: optionalPriceField,
  dispatchTime: optionalText(40),
  payments: paymentSwitchesSchema,
});

export type ShippingFormInput = z.input<typeof shippingFormSchema>;
export type ShippingFormData = z.output<typeof shippingFormSchema>;

// Not a second or another state: what the page was opened with.
const version = z.string().min(1).max(100);

export const updateShippingSchema = z.object({ version, shipping: shippingFormSchema });

export const senderFormSchema = z
  .object({
    company: z.string().trim().min(2, errors.company).max(80, errors.company),
    // Brokers refuse digits in a person's name.
    name: z
      .string()
      .trim()
      .regex(/^[^\d]{2,80}$/, errors.person),
    address: postalAddressSchema,
    phone: phoneSchema,
    email: emailSchema,
    lockerDispatch: z.enum(["drop_off", "courier_pickup"]),
    lockerDropOffPointId: z.string().trim().toUpperCase(),
    labelPageFormat: z.enum(["a6", "a4"]),
  })
  .transform((sender, context) => {
    // The courier takes the parcels, so a code typed in before does not matter and is not kept.
    if (sender.lockerDispatch === "courier_pickup")
      return { ...sender, lockerDropOffPointId: null };
    if (/^[A-Z0-9-]{3,20}$/.test(sender.lockerDropOffPointId)) return sender;
    context.addIssue({
      code: "custom",
      message: checkoutValidation.pickupPoint,
      path: ["lockerDropOffPointId"],
    });
    return z.NEVER;
  });

export type SenderFormInput = z.input<typeof senderFormSchema>;
export type SenderFormData = z.output<typeof senderFormSchema>;

export const updateSenderSchema = z.object({ version, sender: senderFormSchema });

export const integrationIds = ["p24", "furgonetka", "smtp", "fakturownia", "allegro"] as const;
export type IntegrationId = (typeof integrationIds)[number];

export const testableIntegrations = ["p24", "furgonetka", "smtp", "fakturownia"] as const;
export type TestableIntegration = (typeof testableIntegrations)[number];

export const testIntegrationSchema = z.object({ integration: z.enum(testableIntegrations) });
export const connectFurgonetkaSchema = z.object({});
