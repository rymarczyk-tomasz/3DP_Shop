import { ShippingCarrier } from "@/generated/prisma/enums";
import type { SenderFormInput, ShippingFormInput } from "@/lib/validation/shipping-form";

// What the browser sends for the forms of /admin/wysylka, valid unless a test changes it.

type MethodInput = ShippingFormInput["methods"][number];

export const shippingMethodInput = (changes: Partial<MethodInput> = {}): MethodInput => ({
  carrier: ShippingCarrier.INPOST_LOCKER,
  name: "InPost Paczkomat",
  description: "",
  price: "15,99",
  vatRate: "23",
  active: true,
  ...changes,
});

export const shippingInput = (changes: Partial<ShippingFormInput> = {}): ShippingFormInput => ({
  methods: [
    shippingMethodInput(),
    shippingMethodInput({
      carrier: ShippingCarrier.INPOST_COURIER,
      name: "Kurier InPost",
      price: "18,99",
    }),
    shippingMethodInput({ carrier: ShippingCarrier.DPD, name: "Kurier DPD", price: "19,99" }),
  ],
  freeShippingThreshold: "200",
  dispatchTime: "24–48 h",
  payments: { BLIK: true, ONLINE: true, BANK_TRANSFER: true },
  ...changes,
});

export const senderInput = (changes: Partial<SenderFormInput> = {}): SenderFormInput => ({
  company: "Sklep testowy",
  name: "Jan Testowy",
  address: { street: "Fikcyjna 1", postalCode: "00-001", city: "Warszawa" },
  phone: "600 100 200",
  email: "nadawca@example.com",
  lockerDispatch: "drop_off",
  lockerDropOffPointId: "mck01a",
  labelPageFormat: "a6",
  ...changes,
});
