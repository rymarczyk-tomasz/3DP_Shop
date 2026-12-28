import { describe, expect, it } from "vitest";
import { shippingFormContent } from "@/content/pl/shipping-form";
import { PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import { unavailableChoice } from "@/lib/checkout/unavailable-choice";
import { defaultPaymentSwitches, usablePaymentMethods } from "@/lib/payments/payment-methods";
import { senderFormSchema, shippingFormSchema } from "@/lib/validation/shipping-form";
import { senderInput, shippingInput, shippingMethodInput } from "../helpers/shipping-form";

const { errors } = shippingFormContent;

function firstMethod(changes: Parameters<typeof shippingMethodInput>[0]) {
  const [, ...others] = shippingInput().methods;
  return shippingFormSchema.safeParse(
    shippingInput({ methods: [shippingMethodInput(changes), ...others] }),
  );
}

describe("shippingFormSchema", () => {
  it("reads prices into grosze and keeps the order", () => {
    const data = shippingFormSchema.parse(shippingInput());
    expect(data.methods.map(({ carrier, priceGross }) => [carrier, priceGross])).toEqual([
      [ShippingCarrier.INPOST_LOCKER, 1599],
      [ShippingCarrier.INPOST_COURIER, 1899],
      [ShippingCarrier.DPD, 1999],
    ]);
    expect(data.freeShippingThreshold).toBe(20000);
  });

  it("takes empty fields for values that are not set", () => {
    const data = shippingFormSchema.parse(
      shippingInput({ freeShippingThreshold: "", dispatchTime: "  " }),
    );
    expect(data).toMatchObject({ freeShippingThreshold: null, dispatchTime: null });
  });

  it("needs a price only for a method that is on", () => {
    expect(firstMethod({ price: "", active: false }).data?.methods[0]?.priceGross).toBeNull();
    expect(firstMethod({ price: "", active: true }).error?.issues).toMatchObject([
      { path: ["methods", 0, "price"], message: errors.price },
    ]);
  });

  it("allows free delivery and refuses a price that cannot be right", () => {
    expect(firstMethod({ price: "0" }).data?.methods[0]?.priceGross).toBe(0);
    for (const price of ["-1", "1000,01", "15,999", "gratis"]) {
      expect(firstMethod({ price }).success).toBe(false);
    }
  });

  it("refuses another VAT rate, an empty name and an unknown carrier", () => {
    expect(firstMethod({ vatRate: "22" }).success).toBe(false);
    expect(firstMethod({ name: " " }).success).toBe(false);
    expect(firstMethod({ carrier: "POCZTA" as ShippingCarrier }).success).toBe(false);
  });

  it("wants every carrier exactly once", () => {
    const { methods } = shippingInput();
    expect(shippingFormSchema.safeParse(shippingInput({ methods: methods.slice(1) })).success).toBe(
      false,
    );
    const twice = [methods[0]!, methods[0]!, methods[2]!];
    expect(shippingFormSchema.safeParse(shippingInput({ methods: twice })).success).toBe(false);
  });
});

describe("senderFormSchema", () => {
  it("normalises the locker code and needs one only for dropping off", () => {
    expect(senderFormSchema.parse(senderInput()).lockerDropOffPointId).toBe("MCK01A");
    const without = { lockerDropOffPointId: "" };
    expect(senderFormSchema.safeParse(senderInput(without)).success).toBe(false);
    expect(
      senderFormSchema.safeParse(senderInput({ ...without, lockerDispatch: "courier_pickup" }))
        .success,
    ).toBe(true);
  });

  it("refuses digits in the name, which the broker refuses too", () => {
    expect(senderFormSchema.safeParse(senderInput({ name: "3DP Sklep" })).success).toBe(false);
  });
});

describe("usablePaymentMethods", () => {
  const all = [PaymentMethod.BLIK, PaymentMethod.ONLINE, PaymentMethod.BANK_TRANSFER];
  const facts = {
    switches: defaultPaymentSwitches,
    operatorMethods: [PaymentMethod.BLIK, PaymentMethod.ONLINE],
    hasBankAccount: true,
  };

  it("offers everything that is on and works", () => {
    expect(usablePaymentMethods(facts)).toEqual(all);
  });

  it("leaves out what is switched off, unsupported or without an account", () => {
    expect(
      usablePaymentMethods({ ...facts, switches: { ...defaultPaymentSwitches, BLIK: false } }),
    ).toEqual([PaymentMethod.ONLINE, PaymentMethod.BANK_TRANSFER]);
    expect(usablePaymentMethods({ ...facts, operatorMethods: [PaymentMethod.ONLINE] })).toEqual([
      PaymentMethod.ONLINE,
      PaymentMethod.BANK_TRANSFER,
    ]);
    expect(usablePaymentMethods({ ...facts, hasBankAccount: false })).toEqual([
      PaymentMethod.BLIK,
      PaymentMethod.ONLINE,
    ]);
    expect(usablePaymentMethods({ ...facts, operatorMethods: [], hasBankAccount: false })).toEqual(
      [],
    );
  });
});

describe("unavailableChoice", () => {
  const offered = { carriers: ["DPD"], payments: ["ONLINE"] };

  it("names what the shop switched off after it was chosen", () => {
    expect(unavailableChoice({ carrier: "DPD", payment: "ONLINE" }, offered)).toBeNull();
    expect(unavailableChoice({ carrier: "DPD", payment: "BLIK" }, offered)).toBe(
      "payment_unavailable",
    );
    expect(unavailableChoice({ carrier: "INPOST_LOCKER", payment: "BLIK" }, offered)).toBe(
      "shipping_unavailable",
    );
  });
});
