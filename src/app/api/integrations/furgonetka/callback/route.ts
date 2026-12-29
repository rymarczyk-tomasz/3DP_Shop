import { adminPaths } from "@/content/pl/admin";
import { integrationsContent } from "@/content/pl/integrations";
import { hmacSha256 } from "@/lib/crypto";
import { furgonetkaTokenStore } from "@/lib/integrations/furgonetka";
import { furgonetkaProviderId, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import {
  exchangeAuthorizationCode,
  FurgonetkaAuthError,
} from "@/lib/integrations/furgonetka/oauth";
import { verifyOAuthState } from "@/lib/integrations/oauth-state";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";

export const runtime = "nodejs";

const text = integrationsContent.callback;

const attemptsPerIp = { limit: 10, windowMs: 10 * 60 * 1000 };

// A plain page for the owner's browser. The URL carries the authorization code, so it is never
// cached, indexed or sent on as a referrer.
function page(status: number, message: string, note?: string): Response {
  const body = `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${text.title}</title></head><body style="font-family:system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem;line-height:1.5"><h1 style="font-size:1.5rem">${text.title}</h1><p>${message}</p>${note ? `<p>${note}</p>` : ""}<p><a href="${adminPaths.shipping}">${text.panelLink}</a></p></body></html>`;
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

// OAuth2 redirect target (docs/FURGONETKA.md). Only a state signed by the shop is
// accepted: the button in the panel or `npm run furgonetka:connect` starts the flow.
export async function GET(request: Request): Promise<Response> {
  const ip = clientIpFrom(request.headers);
  if (ip) {
    const limit = await consumeRateLimit(`oauth-callback:ip:${hmacSha256(ip)}`, attemptsPerIp);
    if (!limit.allowed) {
      return page(429, text.tooManyRequests);
    }
  }

  const params = new URL(request.url).searchParams;
  const state = params.get("state") ?? "";
  if (!verifyOAuthState(furgonetkaProviderId, state)) {
    return page(400, text.invalidState);
  }
  if (params.get("error")) {
    return page(400, text.denied);
  }
  const code = params.get("code");
  const config = readFurgonetkaConfig();
  if (!code || !config) {
    return page(400, text.failed);
  }

  try {
    const tokens = await exchangeAuthorizationCode(config, code);
    await furgonetkaTokenStore().save(tokens);
  } catch (error) {
    if (error instanceof FurgonetkaAuthError) {
      console.warn(`[furgonetka] connect failed: ${error.message}`);
      return page(502, text.failed);
    }
    throw error;
  }
  console.info(`[furgonetka] connected (${config.sandbox ? "sandbox" : "production"})`);
  return page(200, text.connected, config.sandbox ? text.sandboxNote : undefined);
}
