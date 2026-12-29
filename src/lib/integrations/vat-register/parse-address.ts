import type { FoundCompany } from "@/lib/company-lookup/types";
import { postalAddressSchema } from "@/lib/validation/checkout";

// "TAKA 191/369, 15-360 MIEJSCOWOŚĆ". Everything up to the last comma before the postal code is
// the street. An address of another shape, or one the form would refuse, is left to the customer.
const pattern = /^(.+),\s*(\d{2}-\d{3})\s+(.+)$/;

export function parseRegisterAddress(line: string | null | undefined): FoundCompany["address"] {
  const [, street, postalCode, city] = pattern.exec(line?.trim() ?? "") ?? [];
  return postalAddressSchema.safeParse({ street, postalCode, city }).data ?? null;
}
