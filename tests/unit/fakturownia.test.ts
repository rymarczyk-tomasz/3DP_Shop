import { describe, expect, it } from "vitest";
import { invoiceContent } from "@/content/pl/invoices";
import { InvoiceKind, PaymentMethod } from "@/generated/prisma/enums";
import {
  createFakturowniaClient,
  FakturowniaApiError,
} from "@/lib/integrations/fakturownia/client";
import {
  missingFakturowniaVariables,
  readFakturowniaConfig,
} from "@/lib/integrations/fakturownia/config";
import {
  createFakturowniaInvoiceProvider,
  readKsefStatus,
  toFakturowniaInvoice,
} from "@/lib/integrations/fakturownia/invoices";
import { getInvoiceProvider, getInvoiceProviderById } from "@/lib/invoices/registry";
import {
  InvoiceRefusedError,
  type CorrectionDocument,
  type VatInvoiceDocument,
} from "@/lib/invoices/types";
import { fakeFakturownia, fakturowniaEnv } from "./helpers/fakturownia-fake";

const base = {
  buyer: {
    nip: "1234563218",
    companyName: "Strzelnica Testowa",
    address: { street: "Leśna 1", postalCode: "00-001", city: "Warszawa", country: "PL" as const },
  },
  issueDay: "2027-01-04",
  saleDay: "2027-01-03",
  paidDay: "2027-01-03",
  paymentMethod: PaymentMethod.BLIK,
};
const vat: VatInvoiceDocument = {
  ...base,
  kind: InvoiceKind.INVOICE,
  reference: "1042-abcdefgh",
  lines: [{ name: "Uchwyt", quantity: 3, vatRate: 23, totalGross: 10_000 }],
  totalGross: 10_000,
};
const correction: CorrectionDocument = {
  ...base,
  kind: InvoiceKind.CORRECTION,
  reference: "1042-abcdefgh-K-12345678",
  correctedExternalId: "1000",
  lines: [
    {
      name: "Uchwyt",
      vatRate: 23,
      before: { quantity: 3, totalGross: 10_000 },
      after: { quantity: 2, totalGross: 6667 },
    },
  ],
  totalGross: -3333,
};

function connect(env: Record<string, string> = fakturowniaEnv) {
  const account = fakeFakturownia();
  const config = readFakturowniaConfig(env)!;
  const client = createFakturowniaClient({ config, fetchFn: account.handler });
  return { account, client, provider: createFakturowniaInvoiceProvider({ config, client }) };
}

describe("the FAKTUROWNIA_* variables", () => {
  it("take the name of the account with or without the domain", () => {
    for (const name of ["sklep-testowy", " Sklep-Testowy.fakturownia.pl "]) {
      expect(readFakturowniaConfig({ ...fakturowniaEnv, FAKTUROWNIA_DOMAIN: name })).toMatchObject({
        baseUrl: "https://sklep-testowy.fakturownia.pl",
        ksef: "off",
      });
    }
  });

  it.each(["evil.example.com", "https://a.fakturownia.pl", "a.fakturownia.pl.evil.com", "a/b", ""])(
    "never send the token to %s",
    (name) => {
      expect(readFakturowniaConfig({ ...fakturowniaEnv, FAKTUROWNIA_DOMAIN: name })).toBeNull();
    },
  );

  it("are named when missing", () => {
    expect(missingFakturowniaVariables({ FAKTUROWNIA_API_TOKEN: "x" })).toEqual([
      "FAKTUROWNIA_DOMAIN",
    ]);
  });
});

describe("the invoice provider of the shop", () => {
  const production = { NODE_ENV: "production" };
  it("is a mock only where mocks are allowed", () => {
    expect(getInvoiceProvider({ NODE_ENV: "development" })?.id).toBe("mock");
    expect(getInvoiceProvider(production)).toBeNull();
    expect(getInvoiceProviderById("mock", production)).toBeNull();
  });

  it("is Fakturownia only with its variables", () => {
    expect(getInvoiceProvider({ ...production, ...fakturowniaEnv })?.id).toBe("fakturownia");
    expect(getInvoiceProvider({ ...production, INVOICE_PROVIDER: "fakturownia" })).toBeNull();
    expect(getInvoiceProvider({ INVOICE_PROVIDER: "typo" })).toBeNull();
  });
});

describe("toFakturowniaInvoice", () => {
  it("sends the amount of the whole line, never a unit price", () => {
    const sent = toFakturowniaInvoice(vat);
    expect(sent).toMatchObject({
      kind: "vat",
      number: null,
      oid: "1042-abcdefgh",
      oid_unique: "yes",
      issue_date: "2027-01-04",
      sell_date: "2027-01-03",
      paid_date: "2027-01-03",
      status: "paid",
      paid: "100.00",
      payment_type: "BLIK",
      payment_to_kind: "off",
      buyer_company: true,
      buyer_tax_no: "1234563218",
      calculating_strategy: { position: "keep_gross", sum: "keep_gross" },
    });
    expect(sent.positions).toEqual([
      { name: "Uchwyt", quantity: 3, quantity_unit: "szt.", tax: 23, total_price_gross: "100.00" },
    ]);
  });

  it("leaves the seller to the account", () => {
    expect(Object.keys(toFakturowniaInvoice(vat)).join()).not.toMatch(/seller|department/);
  });

  it("names a bank transfer the way the provider does", () => {
    const paidBy = (paymentMethod: PaymentMethod) =>
      toFakturowniaInvoice({ ...vat, paymentMethod }).payment_type;
    expect(paidBy(PaymentMethod.BANK_TRANSFER)).toBe("transfer");
    expect(paidBy(PaymentMethod.ONLINE)).toBe(invoiceContent.payment.ONLINE);
  });

  it("describes a correction by the state before and after", () => {
    const sent = toFakturowniaInvoice(correction);
    expect(sent).toMatchObject({ kind: "correction", invoice_id: "1000", from_invoice_id: "1000" });
    expect(sent.positions).toEqual([
      expect.objectContaining({
        kind: "correction",
        quantity: -1,
        total_price_gross: "-33.33",
        correction_before_attributes: expect.objectContaining({
          kind: "correction_before",
          quantity: 3,
          total_price_gross: "100.00",
        }),
        correction_after_attributes: expect.objectContaining({
          kind: "correction_after",
          quantity: 2,
          total_price_gross: "66.67",
        }),
      }),
    ]);
  });
});

describe("createFakturowniaInvoiceProvider", () => {
  it("issues, finds exactly that document and gives its PDF", async () => {
    const { account, provider } = connect();
    const issued = await provider.issue(vat);
    expect(issued).toEqual({
      externalId: "1000",
      number: "FV/1000/2026",
      totalGross: 10_000,
      ksefStatus: null,
      ksefNumber: null,
    });
    await provider.issue(correction);
    // The search also returns the correction, whose reference starts the same way.
    expect(await provider.find(vat.reference, InvoiceKind.INVOICE)).toEqual(issued);
    expect(await provider.find("1042", InvoiceKind.INVOICE)).toBeNull();
    expect(await provider.find(vat.reference, InvoiceKind.CORRECTION)).toBeNull();
    const pdf = await provider.getPdf("1000");
    expect(Buffer.from(pdf).toString()).toContain("FV/1000/2026");
    expect(account.posts()).toBe(2);
  });

  it("keeps the token in the header", async () => {
    const { account, provider } = connect();
    await provider.issue(vat);
    await provider.find(vat.reference, InvoiceKind.INVOICE);
    await provider.getPdf("1000");
    for (const { path, authorization } of account.calls) {
      expect(path).not.toContain("secret");
      expect(authorization).toBe(`Bearer ${fakturowniaEnv.FAKTUROWNIA_API_TOKEN}`);
    }
  });

  it("tells a refusal from a call without an answer", async () => {
    const { account, provider } = connect();
    account.accidents.push(
      { status: 422, body: { code: "error", message: { buyer_tax_no: ["1234563218 zły"] } } },
      { status: 422, body: { message: { oid: ["zajęty"] } } },
      { status: 401 },
      { status: 429 },
      { status: 500 },
      "no_network",
    );
    const errors: unknown[] = [];
    for (let i = 0; i < 6; i++) errors.push(await provider.issue(vat).catch((error) => error));
    expect(errors.map((error) => (error as InvoiceRefusedError).reason)).toEqual([
      "data",
      "duplicate",
      "access",
      "access",
      undefined,
      undefined,
    ]);
    expect(errors[4]).toBeInstanceOf(FakturowniaApiError);
    // The name of the field, never what was in it.
    expect(String(errors[0])).toContain("buyer_tax_no");
    expect(String(errors[0])).not.toContain("1234563218");
  });

  it("does not take an error page for a PDF", async () => {
    const { client, account } = connect();
    account.handler.mockResolvedValue(new Response("<html>"));
    const config = readFakturowniaConfig(fakturowniaEnv)!;
    await expect(
      createFakturowniaInvoiceProvider({ config, client }).getPdf("1000"),
    ).rejects.toThrow("not a PDF");
  });
});

describe("readKsefStatus", () => {
  it.each([
    [null, null],
    ["not_applicable", null],
    ["ok", "ACCEPTED"],
    ["demo_processing", "PROCESSING"],
    ["demo_send_error", "REJECTED"],
    ["processing", "PROCESSING"],
    ["status_check_error", "PROCESSING"],
    ["offline", "OFFLINE"],
    ["server_error", "SERVER_ERROR"],
    ["send_error", "REJECTED"],
    ["duplicate_error", "REJECTED"],
    ["not_connected", "REJECTED"],
    ["something_new", "REJECTED"],
    ["demo_ok", "DEMO"],
  ])("reads %s as %s", (status, expected) => {
    expect(readKsefStatus(status, "KSEF-1", "demo")).toBe(expected);
  });

  it("waits for the number", () => {
    expect(readKsefStatus("ok", null, "production")).toBe("PROCESSING");
  });

  it("does not take a document of the demo mode for a real one", () => {
    expect(readKsefStatus("demo_ok", "KSEF-1", "production")).toBe("REJECTED");
  });
});

describe("the name of the file", () => {
  it("is safe in a header", () => {
    expect(invoiceContent.fileName("FV/12/01/2027")).toBe("FV-12-01-2027.pdf");
    expect(invoiceContent.fileName('Ż"\r\n/')).toBe("faktura.pdf");
  });
});
