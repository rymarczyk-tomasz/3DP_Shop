import { describe, expect, it } from "vitest";
import {
  bankTransferDetailsSchema,
  formatAccountNumber,
  parseAccountNumber,
} from "@/lib/payments/bank-transfer";
import { bankTransferDetails } from "../../prisma/seed-data";

const digits = "61109010140000071219812874";

describe("parseAccountNumber", () => {
  it.each([
    "61109010140000071219812874",
    "61 1090 1014 0000 0712 1981 2874",
    "PL61 1090 1014 0000 0712 1981 2874",
    "pl61-1090-1014-0000-0712-1981-2874",
    "  PL61109010140000071219812874 ",
  ])("reads %s", (text) => {
    expect(parseAccountNumber(text)).toBe(digits);
  });

  it.each([
    ["a wrong digit", "61 1090 1014 0000 0712 1981 2875"],
    ["two digits swapped", "61 1090 1014 0000 0712 1918 2874"],
    ["wrong check digits", "16 1090 1014 0000 0712 1981 2874"],
    ["a digit missing", "61 1090 1014 0000 0712 1981 287"],
    ["a digit too many", "61 1090 1014 0000 0712 1981 28740"],
    ["another country", "DE89 3704 0044 0532 0130 00"],
    ["zeros", "PL00 0000 0000 0000 0000 0000 0000"],
    ["a placeholder", "[KONTO]"],
    ["nothing", ""],
  ])("refuses %s", (_, text) => {
    expect(parseAccountNumber(text)).toBeNull();
  });
});

describe("bankTransferDetailsSchema", () => {
  it("shows the account number in groups, however it was saved", () => {
    expect(formatAccountNumber(digits)).toBe("PL61 1090 1014 0000 0712 1981 2874");
    expect(
      bankTransferDetailsSchema.parse({ recipient: "Sklep", accountNumber: digits }).accountNumber,
    ).toBe("PL61 1090 1014 0000 0712 1981 2874");
  });

  it("takes an account that does not add up for none", () => {
    const saved = { recipient: "Sklep", accountNumber: "PL00 0000 0000 0000 0000 0000 0000" };
    expect(bankTransferDetailsSchema.safeParse(saved).success).toBe(false);
  });

  it("accepts the account of the sample data", () => {
    expect(bankTransferDetailsSchema.parse(bankTransferDetails)).toEqual(bankTransferDetails);
  });
});
