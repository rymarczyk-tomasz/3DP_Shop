import { z } from "zod";
import { invoiceContent } from "@/content/pl/invoices";
import { InvoiceKind, KsefStatus, PaymentMethod } from "@/generated/prisma/enums";
import { FakturowniaApiError, type FakturowniaClient } from "@/lib/integrations/fakturownia/client";
import {
  fakturowniaProviderId,
  type FakturowniaConfig,
} from "@/lib/integrations/fakturownia/config";
import {
  InvoiceRefusedError,
  type InvoiceDocument,
  type InvoiceProvider,
  type IssuedInvoice,
} from "@/lib/invoices/types";
import { groszeToDecimal, parsePLN } from "@/lib/money";

// https://github.com/fakturownia/api (README.md, KSeF.md). What the shop relies on is written down
// in docs/FAKTUROWNIA.md.

// "123.45", "123.0" or 123.45. A correction has a minus.
function toGrosze(value: string | number | null | undefined): number | null {
  const text = String(value ?? "").trim();
  if (!/^-?\d+([.,]\d{1,2})?$/.test(text)) return null;
  const grosze = parsePLN(text.replace("-", ""));
  return text.startsWith("-") ? -grosze : grosze;
}

const invoiceSchema = z.object({
  id: z.union([z.number().int(), z.string().regex(/^\d+$/)]).transform(String),
  number: z.string().min(1),
  price_gross: z.union([z.string(), z.number()]).nullish(),
  gov_status: z.string().nullish(),
  gov_id: z.string().nullish(),
});

const listSchema = z.array(
  z.object({ id: invoiceSchema.shape.id, oid: z.string().nullish(), kind: z.string().nullish() }),
);

const readFields = "id,number,price_gross,gov_status,gov_id";

const demoPrefix = "demo_";

// KSeF.md, "Możliwe statusy". Statuses of the demo mode carry a prefix; a document accepted there
// is not in the real KSeF, so it counts only while the shop is set to test it.
export function readKsefStatus(
  status: string | null | undefined,
  number: string | null | undefined,
  mode: FakturowniaConfig["ksef"],
): IssuedInvoice["ksefStatus"] {
  if (!status || status === "not_applicable") return null;
  if (status === `${demoPrefix}ok`) {
    return mode === "production" ? KsefStatus.REJECTED : KsefStatus.DEMO;
  }
  switch (status.replace(demoPrefix, "")) {
    case "ok":
      // Without its number it is not ready for the customer yet.
      return number ? KsefStatus.ACCEPTED : KsefStatus.PROCESSING;
    case "processing":
    // The document may have been accepted already, so it must not be sent again.
    case "status_check_error":
      return KsefStatus.PROCESSING;
    case "offline":
      return KsefStatus.OFFLINE;
    case "server_error":
      return "SERVER_ERROR";
    default:
      return KsefStatus.REJECTED;
  }
}

function toIssued(answer: unknown, mode: FakturowniaConfig["ksef"]): IssuedInvoice {
  const invoice = invoiceSchema.parse(answer);
  return {
    externalId: invoice.id,
    number: invoice.number,
    totalGross: toGrosze(invoice.price_gross),
    ksefStatus: readKsefStatus(invoice.gov_status, invoice.gov_id, mode),
    ksefNumber: invoice.gov_id || null,
  };
}

const kinds = {
  [InvoiceKind.INVOICE]: "vat",
  [InvoiceKind.CORRECTION]: "correction",
} as const;

export function toFakturowniaInvoice(document: InvoiceDocument): Record<string, unknown> {
  const { buyer, paymentMethod } = document;
  const common = {
    kind: kinds[document.kind],
    // The next number of the account's own series.
    number: null,
    oid: document.reference,
    oid_unique: "yes",
    issue_date: document.issueDay,
    sell_date: document.saleDay,
    // The seller is the company set up in the account: no seller_* and no department_id.
    buyer_company: true,
    buyer_name: buyer.companyName,
    buyer_tax_no: buyer.nip,
    buyer_street: buyer.address.street,
    buyer_post_code: buyer.address.postalCode,
    buyer_city: buyer.address.city,
    buyer_country: buyer.address.country,
    currency: "PLN",
    lang: "pl",
    show_discount: "0",
    payment_type:
      paymentMethod === PaymentMethod.BANK_TRANSFER
        ? "transfer"
        : invoiceContent.payment[paymentMethod],
    // Already paid, so there is no term.
    payment_to_kind: "off",
    status: "paid",
    paid_date: document.paidDay,
    // Counts from the gross amounts and keeps them, on every line and in the sum.
    calculating_strategy: {
      position: "keep_gross",
      sum: "keep_gross",
      invoice_form_price_kind: "gross",
    },
  };
  if (document.kind === InvoiceKind.INVOICE) {
    return {
      ...common,
      paid: groszeToDecimal(document.totalGross),
      positions: document.lines.map(({ name, quantity, vatRate, totalGross }) => ({
        name,
        quantity,
        quantity_unit: invoiceContent.unit,
        tax: vatRate,
        total_price_gross: groszeToDecimal(totalGross),
      })),
    };
  }
  return {
    ...common,
    correction_reason: invoiceContent.correctionReason,
    invoice_id: document.correctedExternalId,
    from_invoice_id: document.correctedExternalId,
    positions: document.lines.map(({ name, vatRate, before, after }) => {
      const state = (kind: string, quantity: number, totalGross: number) => ({
        name,
        quantity,
        quantity_unit: invoiceContent.unit,
        tax: vatRate,
        total_price_gross: groszeToDecimal(totalGross),
        kind,
      });
      return {
        ...state(
          "correction",
          after.quantity - before.quantity,
          after.totalGross - before.totalGross,
        ),
        correction_before_attributes: state(
          "correction_before",
          before.quantity,
          before.totalGross,
        ),
        correction_after_attributes: state("correction_after", after.quantity, after.totalGross),
      };
    }),
  };
}

// 400, 409 and 422 speak about the document. With 401, 403, 404 and 429 nothing was read.
const dataStatuses = [400, 409, 422];
const accessStatuses = [401, 403, 404, 429];

export function createFakturowniaInvoiceProvider({
  config,
  client,
}: {
  config: FakturowniaConfig;
  client: FakturowniaClient;
}): InvoiceProvider {
  const pathOf = (externalId: string, type: "json" | "pdf") =>
    `/invoices/${encodeURIComponent(externalId)}.${type}`;

  async function get(externalId: string): Promise<IssuedInvoice> {
    return toIssued(
      await client.json("GET", pathOf(externalId, "json"), {
        query: { "fields[invoice]": readFields },
      }),
      config.ksef,
    );
  }

  return {
    id: fakturowniaProviderId,
    usesKsef: config.ksef !== "off",

    async issue(document) {
      let answer: unknown;
      try {
        answer = await client.json("POST", "/invoices.json", {
          body: { invoice: toFakturowniaInvoice(document) },
        });
      } catch (error) {
        if (error instanceof FakturowniaApiError) {
          const { status, message, fields } = error;
          if (fields.includes("oid")) throw new InvoiceRefusedError("duplicate", message);
          if (dataStatuses.includes(status)) throw new InvoiceRefusedError("data", message);
          if (accessStatuses.includes(status)) throw new InvoiceRefusedError("access", message);
        }
        throw error;
      }
      const issued = toIssued(answer, config.ksef);
      return issued.totalGross === null ? get(issued.externalId) : issued;
    },

    async find(reference, kind) {
      const answer = await client.json("GET", "/invoices.json", {
        query: { oid: reference, period: "all", per_page: "100" },
      });
      // The search may be looser than an exact match.
      const found = listSchema
        .parse(answer)
        .find((invoice) => invoice.oid === reference && invoice.kind === kinds[kind]);
      return found ? get(found.id) : null;
    },

    get,

    async sendToKsef(externalId) {
      return toIssued(
        await client.json("GET", pathOf(externalId, "json"), { query: { send_to_ksef: "yes" } }),
        config.ksef,
      );
    },

    async getPdf(externalId) {
      const data = await client.file(pathOf(externalId, "pdf"));
      // An error page with status 200 must not reach a customer as an invoice.
      if (Buffer.from(data.subarray(0, 5)).toString("latin1") !== "%PDF-") {
        throw new Error("Fakturownia answered with something that is not a PDF");
      }
      return data;
    },
  };
}
