import { vi } from "vitest";
import { groszeToDecimal, parsePLN } from "@/lib/money";

// An account at Fakturownia that keeps what it was sent, after the official README and KSeF.md.
// Everything it does not know is an error, so a test notices a call nobody planned.

export const fakturowniaEnv = {
  INVOICE_PROVIDER: "fakturownia",
  FAKTUROWNIA_DOMAIN: "sklep-testowy",
  FAKTUROWNIA_API_TOKEN: "very-secret-token/sklep-testowy",
  FAKTUROWNIA_KSEF: "",
};

type SentPosition = { total_price_gross: string };
export type SentInvoice = Record<string, unknown> & {
  kind: string;
  oid: string;
  positions: SentPosition[];
};
export type StoredInvoice = {
  id: number;
  number: string;
  sent: SentInvoice;
  price_gross: string;
  gov_status: string | null;
  gov_id: string | null;
};

type Call = { method: string; path: string; authorization: string | null };

// What happens to the next POST: "lost" creates the invoice, but the answer never arrives.
type Accident = "lost" | "no_network" | { status: number; body?: unknown };

const signed = (value: string) =>
  value.startsWith("-") ? -parsePLN(value.slice(1)) : parsePLN(value);

export function fakeFakturownia() {
  const invoices: StoredInvoice[] = [];
  const calls: Call[] = [];
  const accidents: Accident[] = [];
  const state = {
    // Added to the total the account counts.
    roundingError: 0,
    // gov_status given to a document once the shop asks for it to be sent.
    ksefAnswer: "processing" as string | null,
    down: false,
  };

  const view = ({ sent, ...invoice }: StoredInvoice) => ({
    ...invoice,
    kind: sent.kind,
    oid: sent.oid,
  });

  function create(sent: SentInvoice): Response {
    if (sent.oid_unique === "yes" && invoices.some((invoice) => invoice.sent.oid === sent.oid)) {
      return Response.json({ code: "error", message: { oid: ["zajęty"] } }, { status: 422 });
    }
    const total =
      sent.positions.reduce((sum, position) => sum + signed(position.total_price_gross), 0) +
      state.roundingError;
    const id = 1000 + invoices.length;
    const invoice: StoredInvoice = {
      id,
      number: `${sent.kind === "vat" ? "FV" : "KOR"}/${id}/2026`,
      sent,
      price_gross: groszeToDecimal(total),
      gov_status: null,
      gov_id: null,
    };
    invoices.push(invoice);
    return Response.json(view(invoice), { status: 201 });
  }

  const handler = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const headers = new Headers(init?.headers);
    calls.push({
      method,
      path: url.pathname + url.search,
      authorization: headers.get("authorization"),
    });
    if (url.origin !== "https://sklep-testowy.fakturownia.pl") throw new Error("Unknown host");
    if (state.down) throw new TypeError("fetch failed");

    if (method === "POST" && url.pathname === "/invoices.json") {
      const accident = accidents.shift();
      if (accident === "no_network") throw new TypeError("fetch failed");
      if (typeof accident === "object") {
        return Response.json(accident.body ?? {}, { status: accident.status });
      }
      const { invoice } = JSON.parse(String(init?.body)) as { invoice: SentInvoice };
      const answer = create(invoice);
      if (accident === "lost") throw new DOMException("timed out", "TimeoutError");
      return answer;
    }
    if (method === "GET" && url.pathname === "/departments.json") return Response.json([{ id: 1 }]);
    if (method === "GET" && url.pathname === "/invoices.json") {
      const oid = url.searchParams.get("oid") ?? "";
      // Deliberately loose: the shop must compare the number itself.
      return Response.json(invoices.filter(({ sent }) => sent.oid.startsWith(oid)).map(view));
    }
    const [, id, type] = /^\/invoices\/(\d+)\.(json|pdf)$/.exec(url.pathname) ?? [];
    const invoice = invoices.find((candidate) => String(candidate.id) === id);
    if (method !== "GET" || !invoice) return new Response("Not Found", { status: 404 });
    if (type === "pdf") return new Response(`%PDF-1.4 ${invoice.number}`);
    if (url.searchParams.get("send_to_ksef") === "yes") invoice.gov_status = state.ksefAnswer;
    return Response.json(view(invoice));
  });

  return {
    handler,
    invoices,
    calls,
    accidents,
    state,
    posts: () => calls.filter(({ method }) => method === "POST").length,
    sends: () => calls.filter(({ path }) => path.includes("send_to_ksef")).length,
    answerFromKsef(status: string, number: string | null = null) {
      for (const invoice of invoices) {
        if (invoice.gov_status === null) continue;
        invoice.gov_status = status;
        invoice.gov_id = number;
      }
    },
  };
}
