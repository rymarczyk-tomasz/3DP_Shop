import type { FakturowniaConfig } from "@/lib/integrations/fakturownia/config";
import type { FetchLike } from "@/lib/integrations/p24/client";

const timeoutMs = 20_000;

// The status and the names of the refused fields ("buyer_tax_no"). The messages themselves may
// quote what was sent, so they stay out of the error and of the logs.
export class FakturowniaApiError extends Error {
  constructor(
    readonly status: number,
    readonly fields: readonly string[] = [],
  ) {
    super(`Fakturownia API HTTP ${status}${fields.length > 0 ? ` (${fields.join(", ")})` : ""}`);
    this.name = "FakturowniaApiError";
  }
}

// {"code":"error","message":{"buyer_tax_no":["- nie może być puste"]}}
function refusedFields(body: unknown): string[] {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message !== "object" || message === null) return [];
  return Object.keys(message)
    .filter((name) => /^[a-z_.]{1,60}$/.test(name))
    .slice(0, 10);
}

export type FakturowniaClient = {
  // Parsed JSON of a 2xx answer. Any other status throws FakturowniaApiError.
  json(
    method: "GET" | "POST",
    path: string,
    options?: { query?: Record<string, string>; body?: unknown },
  ): Promise<unknown>;
  file(path: string): Promise<Uint8Array<ArrayBuffer>>;
};

export function createFakturowniaClient({
  config,
  fetchFn = fetch,
}: {
  config: FakturowniaConfig;
  fetchFn?: FetchLike;
}): FakturowniaClient {
  // The token goes only in the header: in an address it would end up in logs.
  const authorization = `Bearer ${config.apiToken}`;

  return {
    async json(method, path, { query = {}, body } = {}) {
      const url = new URL(path, config.baseUrl);
      for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
      const response = await fetchFn(url, {
        method,
        headers: {
          authorization,
          accept: "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      const parsed: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new FakturowniaApiError(response.status, refusedFields(parsed));
      return parsed;
    },

    async file(path) {
      const response = await fetchFn(new URL(path, config.baseUrl), {
        headers: { authorization },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new FakturowniaApiError(response.status);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}
