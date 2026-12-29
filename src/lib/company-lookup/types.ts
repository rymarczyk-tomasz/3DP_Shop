import type { CompanyDetails } from "@/lib/validation/checkout";

// What a public register says about a company. A part is null when the form would not take it: a name
// that is too long, an address of an unknown shape. The customer then fills it in.
export type FoundCompany = {
  companyName: string | null;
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
