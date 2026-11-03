import { describe, expect, it } from "vitest";
import { checkoutValidation } from "@/content/pl/checkout";
import {
  checkoutSchema,
  isValidNip,
  nipSchema,
  phoneSchema,
  type CheckoutInput,
} from "@/lib/validation/checkout";

const valid: CheckoutInput = {
  contact: { name: "Jan Kowalski", email: " Jan.Kowalski@Example.com ", phone: "600 100 200" },
  shipping: { carrier: "INPOST_LOCKER", pickupPointId: "MCK01A" },
  payment: { method: "BANK_TRANSFER" },
  invoice: { wantsInvoice: false },
  consents: { terms: true, privacy: true },
};

function messagesFor(input: unknown): string[] {
  const result = checkoutSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("isValidNip", () => {
  // For 1234563218: 6·1 + 5·2 + 7·3 + 2·4 + 3·5 + 4·6 + 5·3 + 6·2 + 7·1 = 118, and 118 mod 11 = 8.
  it.each(["1234563218", "5260250995", "7740001454"])("accepts %s", (nip) => {
    expect(isValidNip(nip)).toBe(true);
  });

  it.each(["1234563217", "123456321", "12345632189", "abcdefghij", "0000000001"])(
    "rejects %s",
    (nip) => {
      expect(isValidNip(nip)).toBe(false);
    },
  );

  it("rejects a NIP whose weighted sum leaves 10, which no check digit can match", () => {
    // 2·5 = 10, and every other digit is 0.
    expect(isValidNip("0005000000")).toBe(false);
  });
});

describe("nipSchema", () => {
  it("strips the PL prefix, spaces and dashes", () => {
    expect(nipSchema.parse("PL 123-456-32-18")).toBe("1234563218");
  });
});

describe("phoneSchema", () => {
  it.each(["600100200", "+48 600 100 200", "0048600100200", "(22) 123-45-67"])(
    "normalises %s to nine digits",
    (phone) => {
      expect(phoneSchema.parse(phone)).toMatch(/^\d{9}$/);
    },
  );

  it.each(["60010020", "0600100200", "+49600100200", "telefon"])("rejects %s", (phone) => {
    expect(phoneSchema.safeParse(phone).success).toBe(false);
  });
});

describe("checkoutSchema", () => {
  it("accepts a complete order and normalises the e-mail", () => {
    const data = checkoutSchema.parse(valid);
    expect(data.contact.email).toBe("jan.kowalski@example.com");
    expect(data.contact.phone).toBe("600100200");
    expect(data.consents.newsletter).toBe(false);
  });

  it("requires the terms and the privacy policy", () => {
    const messages = messagesFor({ ...valid, consents: { terms: false, privacy: false } });
    expect(messages).toContain(checkoutValidation.termsRequired);
    expect(messages).toContain(checkoutValidation.privacyRequired);
  });

  it("requires an address for a courier and no pickup point", () => {
    expect(messagesFor({ ...valid, shipping: { carrier: "DPD" } })).not.toEqual([]);
    const courier = {
      carrier: "INPOST_COURIER",
      address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa" },
    };
    expect(messagesFor({ ...valid, shipping: courier })).toEqual([]);
    const badPostalCode = { ...courier, address: { ...courier.address, postalCode: "00001" } };
    expect(messagesFor({ ...valid, shipping: badPostalCode })).toEqual([
      checkoutValidation.postalCode,
    ]);
  });

  it("refuses personal pickup and cash on delivery", () => {
    expect(messagesFor({ ...valid, shipping: { carrier: "PICKUP" } })).not.toEqual([]);
    expect(messagesFor({ ...valid, payment: { method: "COD" } })).not.toEqual([]);
  });

  it("requires a six-digit BLIK code for BLIK", () => {
    expect(messagesFor({ ...valid, payment: { method: "BLIK", blikCode: "12345" } })).toEqual([
      checkoutValidation.blikCode,
    ]);
    expect(messagesFor({ ...valid, payment: { method: "BLIK", blikCode: "777123" } })).toEqual([]);
  });

  it("validates the company NIP when an invoice is wanted", () => {
    const invoice = {
      wantsInvoice: true,
      nip: "1234563217",
      companyName: "Firma Testowa sp. z o.o.",
      address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa" },
    };
    expect(messagesFor({ ...valid, invoice })).toEqual([checkoutValidation.nip]);
    expect(messagesFor({ ...valid, invoice: { ...invoice, nip: "1234563218" } })).toEqual([]);
  });
});
