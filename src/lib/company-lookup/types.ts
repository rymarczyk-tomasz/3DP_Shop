import type { CompanyDetails } from "@/lib/validation/checkout";

// What a public register says about a company. The address is null when it cannot be split into the
// fields of the form; the customer then fills it in.
export type FoundCompany = {
  companyName: string;
  address: CompanyDetails["address"] | null;
};

// Null for a NIP the register does not know. Throws when it does not answer.
export type FindCompany = (nip: string) => Promise<FoundCompany | null>;

export const companyLookupErrors = [
  "invalid_nip",
  "not_found",
  "rate_limited",
  "unavailable",
] as const;
export type CompanyLookupError = (typeof companyLookupErrors)[number];
