import { z } from "zod";

// StoreSetting key. Changed only with the password and a 2FA code.
export const bankTransferDetailsKey = "bankTransferDetails";

// "61109010140000071219812874" from any usual way of writing a Polish account number (NRB, or IBAN
// with "PL"), or null when the digits do not add up (ISO 13616, modulo 97).
export function parseAccountNumber(text: string): string | null {
  const digits = text.replace(/[\s-]/g, "").replace(/^PL/i, "");
  if (!/^\d{26}$/.test(digits)) return null;
  // The bank and the account, then "PL" as 2521, then the check digits.
  const rearranged = `${digits.slice(2)}2521${digits.slice(0, 2)}`;
  return BigInt(rearranged) % 97n === 1n ? digits : null;
}

// "PL61 1090 1014 0000 0712 1981 2874".
export const formatAccountNumber = (digits: string): string =>
  `PL${digits}`.replace(/(.{4})(?=.)/g, "$1 ");

// An account number that does not add up counts as none: a customer must never get it.
export const bankTransferDetailsSchema = z.object({
  recipient: z.string().trim().min(1),
  accountNumber: z.string().transform((text, context) => {
    const digits = parseAccountNumber(text);
    if (digits) return formatAccountNumber(digits);
    context.addIssue({ code: "custom", message: "Invalid account number" });
    return z.NEVER;
  }),
  bankName: z.string().trim().min(1).optional(),
});

export type BankTransferDetails = z.infer<typeof bankTransferDetailsSchema>;

export function bankTransferTitle(orderNumber: number): string {
  return `Zamówienie ${orderNumber}`;
}
