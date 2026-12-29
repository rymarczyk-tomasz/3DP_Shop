import type { FindCompany } from "@/lib/company-lookup/types";

export const mockCompanyNip = "1234563218";

// Knows one company. Every other correct NIP is unknown.
export const findMockCompany: FindCompany = async (nip) =>
  nip === mockCompanyNip
    ? {
        companyName: "Firma Testowa sp. z o.o.",
        address: { street: "Testowa 1/2", postalCode: "00-001", city: "Warszawa" },
      }
    : null;
