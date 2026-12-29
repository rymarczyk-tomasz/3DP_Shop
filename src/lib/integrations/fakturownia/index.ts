import { createFakturowniaClient } from "@/lib/integrations/fakturownia/client";
import { readFakturowniaConfig } from "@/lib/integrations/fakturownia/config";
import { createFakturowniaInvoiceProvider } from "@/lib/integrations/fakturownia/invoices";
import type { InvoiceProvider } from "@/lib/invoices/types";

type Env = Record<string, string | undefined>;

// Null when the FAKTUROWNIA_* variables are incomplete.
export function getFakturowniaInvoiceProvider(env: Env = process.env): InvoiceProvider | null {
  const config = readFakturowniaConfig(env);
  return (
    config &&
    createFakturowniaInvoiceProvider({ config, client: createFakturowniaClient({ config }) })
  );
}
