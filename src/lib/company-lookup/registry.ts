import type { FindCompany } from "@/lib/company-lookup/types";
import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { findMockCompany } from "@/lib/integrations/mock/company-lookup";
import { findCompanyInVatRegister } from "@/lib/integrations/vat-register";

type Env = Record<string, string | undefined>;

// Production always asks the register, which needs no key. Development and tests ask it only when
// told to, so no NIP leaves the machine by accident.
export function companyRegister(env: Env = process.env): FindCompany {
  const real = env.COMPANY_LOOKUP_PROVIDER?.trim() === "vat-register";
  return real || !areMockProvidersAllowed(env) ? findCompanyInVatRegister : findMockCompany;
}
