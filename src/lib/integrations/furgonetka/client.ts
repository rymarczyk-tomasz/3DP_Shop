import { z } from "zod";
import type { FurgonetkaAuth } from "@/lib/integrations/furgonetka/auth";
import type { FurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import type { FetchLike } from "@/lib/integrations/furgonetka/oauth";

// REST client (docs/FURGONETKA.md, "Ustalenia z rozpoznania API"). Every call names its API
// version, because an unknown or missing version silently returns another shape of the data.

export type FurgonetkaApiVersion = 1 | 2;

type RequestOptions = {
  version: FurgonetkaApiVersion;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  accept?: string;
};

export type FurgonetkaFieldError = { path: string; code: string };

// Only paths and codes, which name the field and the rule. Messages may repeat the values
// that were sent (addresses, phone numbers), so they never reach the error or the logs.
export class FurgonetkaApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    readonly fieldErrors: readonly FurgonetkaFieldError[],
    readonly retryAfterSeconds: number | null = null,
  ) {
    const details = [code, ...fieldErrors.map((error) => `${error.path}:${error.code}`)]
      .filter(Boolean)
      .join(", ");
    super(`Furgonetka API HTTP ${status}${details ? ` (${details})` : ""}`);
    this.name = "FurgonetkaApiError";
  }

  hasCode(code: string): boolean {
    return this.code === code || this.fieldErrors.some((error) => error.code === code);
  }
}

const errorBodySchema = z.union([
  z.object({
    errors: z.array(z.object({ path: z.string().catch(""), code: z.string().catch("") })),
  }),
  z.object({ code: z.string().catch("") }),
]);

async function toApiError(response: Response): Promise<FurgonetkaApiError> {
  const parsed = errorBodySchema.safeParse(await response.json().catch(() => null));
  const retryAfter = Number(response.headers.get("x-ratelimit-retry-after"));
  const retryAfterSeconds = response.status === 429 && retryAfter > 0 ? retryAfter : null;
  if (!parsed.success) {
    return new FurgonetkaApiError(response.status, null, [], retryAfterSeconds);
  }
  if ("errors" in parsed.data) {
    return new FurgonetkaApiError(response.status, null, parsed.data.errors, retryAfterSeconds);
  }
  return new FurgonetkaApiError(response.status, parsed.data.code || null, [], retryAfterSeconds);
}

const mediaType = (version: FurgonetkaApiVersion) => `application/vnd.furgonetka.v${version}+json`;

export type FurgonetkaClient = {
  // Parsed JSON, or null for 204 No Content.
  json(method: string, path: string, options: RequestOptions): Promise<unknown>;
  // Raw response for files (labels). Non-2xx statuses throw like json().
  raw(method: string, path: string, options: RequestOptions): Promise<Response>;
};

export function createFurgonetkaClient({
  config,
  auth,
  fetchFn = fetch,
}: {
  config: FurgonetkaConfig;
  auth: FurgonetkaAuth;
  fetchFn?: FetchLike;
}): FurgonetkaClient {
  async function send(method: string, path: string, options: RequestOptions, token: string) {
    const url = new URL(path, config.apiBaseUrl);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
      accept: options.accept ?? mediaType(options.version),
      "x-language": "en_GB",
    };
    if (options.body !== undefined) {
      headers["content-type"] = mediaType(options.version);
    }
    return fetchFn(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(20_000),
    });
  }

  async function raw(method: string, path: string, options: RequestOptions): Promise<Response> {
    const token = await auth.getAccessToken();
    let response = await send(method, path, options, token);
    // A refresh elsewhere revokes the old token at once, so one retry with the current token.
    if (response.status === 401) {
      response = await send(method, path, options, await auth.recoverFromUnauthorized(token));
    }
    if (!response.ok) {
      throw await toApiError(response);
    }
    return response;
  }

  return {
    raw,
    async json(method, path, options) {
      const response = await raw(method, path, options);
      if (response.status === 204) {
        return null;
      }
      const text = await response.text();
      return text ? (JSON.parse(text) as unknown) : null;
    },
  };
}
