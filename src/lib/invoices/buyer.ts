import { z } from "zod";
import type { InvoiceBuyer } from "@/lib/invoices/types";
import type { PostalAddress } from "@/lib/shipping/types";
import type { CompanyDetails } from "@/lib/validation/checkout";

// Order.invoiceData as it was saved at checkout or by the admin.
const storedBuyerSchema = z.object({
  nip: z.string().min(1),
  companyName: z.string().min(1),
  address: z
    .object({
      street: z.string().min(1),
      postalCode: z.string().min(1),
      city: z.string().min(1),
    })
    .transform((address): PostalAddress => ({ ...address, country: "PL" }))
    .nullable()
    .catch(null),
});

export type StoredBuyer = z.output<typeof storedBuyerSchema>;

export function readStoredBuyer(order: {
  wantsInvoice: boolean;
  invoiceData: unknown;
}): StoredBuyer | null {
  if (!order.wantsInvoice) return null;
  return storedBuyerSchema.safeParse(order.invoiceData).data ?? null;
}

// Null when something an invoice needs is missing.
export function readInvoiceBuyer(
  order: Parameters<typeof readStoredBuyer>[0],
): InvoiceBuyer | null {
  const stored = readStoredBuyer(order);
  return stored?.address ? { ...stored, address: stored.address } : null;
}

// What readStoredBuyer() reads back.
export const storedBuyerOf = ({ nip, companyName, address }: CompanyDetails) => ({
  nip,
  companyName,
  address: { ...address, country: "PL" },
});
