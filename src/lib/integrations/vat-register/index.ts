import { z } from "zod";
import type { FindCompany } from "@/lib/company-lookup/types";
import { parseRegisterAddress } from "@/lib/integrations/vat-register/parse-address";
import { companyDetailsSchema } from "@/lib/validation/checkout";
import { warsawDayKey } from "@/lib/warsaw-day";

// The register of VAT taxpayers of the Ministry of Finance: public, without a key, 100 searches a
// day from one address (docs/FAKTUROWNIA.md, "Dane firmy po NIP").
const baseUrl = "https://wykazpodatnikowvat.mf.gov.pl";
const timeoutMs = 5000;

// Only what the form needs. The answer also has bank accounts and names of people, which are
// dropped here.
const answerSchema = z.object({
  result: z.object({
    subject: z
      .object({
        name: z.string(),
        residenceAddress: z.string().nullish(),
        workingAddress: z.string().nullish(),
      })
      .nullable(),
  }),
});

export const findCompanyInVatRegister: FindCompany = async (nip) => {
  const url = new URL(`/api/search/nip/${nip}`, baseUrl);
  url.searchParams.set("date", warsawDayKey(new Date()));
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`VAT register HTTP ${response.status}`);
  const { subject } = answerSchema.parse(await response.json()).result;
  if (!subject) return null;
  return {
    companyName: companyDetailsSchema.shape.companyName.safeParse(subject.name).data ?? null,
    // The registered office; a sole trader may have only the place of business.
    address: parseRegisterAddress(subject.residenceAddress ?? subject.workingAddress),
  };
};
