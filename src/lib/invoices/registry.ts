import { getFakturowniaInvoiceProvider } from "@/lib/integrations/fakturownia";
import { fakturowniaProviderId } from "@/lib/integrations/fakturownia/config";
import { areMockProvidersAllowed } from "@/lib/integrations/mock-guard";
import { createMockInvoiceProvider, mockInvoiceProviderId } from "@/lib/integrations/mock/invoices";
import type { InvoiceProvider } from "@/lib/invoices/types";

type Env = Record<string, string | undefined>;

export function configuredInvoiceProviderId(env: Env = process.env): string {
  return env.INVOICE_PROVIDER?.trim() || mockInvoiceProviderId;
}

export function getInvoiceProviderById(
  id: string | null,
  env: Env = process.env,
): InvoiceProvider | null {
  switch (id) {
    case mockInvoiceProviderId:
      return areMockProvidersAllowed(env) ? createMockInvoiceProvider() : null;
    case fakturowniaProviderId:
      return getFakturowniaInvoiceProvider(env);
    default:
      return null;
  }
}

// Unlike payments and shipping, invoices are optional: null means that the shop issues none and
// everything else works as usual. The mock never runs on a real server, so there an empty
// INVOICE_PROVIDER switches invoices off.
export function getInvoiceProvider(env: Env = process.env): InvoiceProvider | null {
  return getInvoiceProviderById(configuredInvoiceProviderId(env), env);
}
