import { z } from "zod";
import type { P24Config } from "@/lib/integrations/p24/config";

export type FetchLike = (input: URL | string, init?: RequestInit) => Promise<Response>;

// The error text P24 sends names the rule ("Invalid input data", "Incorrect authentication").
// It is kept only when it looks like such a message, so a value that was sent (an e-mail) never
// reaches the logs.
const safeMessage = /^[A-Za-z0-9 _.,:'()-]{1,120}$/;

export class P24ApiError extends Error {
  constructor(
    readonly status: number,
    readonly apiMessage: string | null,
    // Parsed body of the error answer, for callers that read it (refund conflicts).
    readonly body: unknown,
  ) {
    super(`Przelewy24 API HTTP ${status}${apiMessage ? ` (${apiMessage})` : ""}`);
    this.name = "P24ApiError";
  }
}

const errorBodySchema = z.object({ error: z.unknown() });

function readApiMessage(body: unknown): string | null {
  const parsed = errorBodySchema.safeParse(body);
  if (!parsed.success || typeof parsed.data.error !== "string") {
    return null;
  }
  const message = parsed.data.error;
  return safeMessage.test(message) && !message.includes("@") ? message : null;
}

export type P24Client = {
  // Parsed JSON of a 2xx answer. Any other status throws P24ApiError.
  json(method: "GET" | "POST" | "PUT", path: string, body?: unknown): Promise<unknown>;
};

export function createP24Client({
  config,
  fetchFn = fetch,
}: {
  config: P24Config;
  fetchFn?: FetchLike;
}): P24Client {
  const authorization = `Basic ${Buffer.from(`${config.posId}:${config.apiKey}`).toString("base64")}`;

  return {
    async json(method, path, body) {
      const response = await fetchFn(new URL(`/api/v1${path}`, config.baseUrl), {
        method,
        headers: {
          authorization,
          accept: "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      const text = await response.text();
      let parsed: unknown = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        parsed = null;
      }
      if (!response.ok) {
        throw new P24ApiError(response.status, readApiMessage(parsed), parsed);
      }
      return parsed;
    },
  };
}
