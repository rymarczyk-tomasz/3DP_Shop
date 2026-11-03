// One-time connection of the owner's Furgonetka account: npm run furgonetka:connect
// Prints a link to approve in the browser. The dev server must be running, because Furgonetka
// redirects to /api/integrations/furgonetka/callback, which exchanges the code within 30 s.
import "dotenv/config";
import { readFurgonetkaConfig } from "../src/lib/integrations/furgonetka/config";
import { buildAuthorizeUrl } from "../src/lib/integrations/furgonetka/oauth";
import { createOAuthState, oauthStateTtlMs } from "../src/lib/integrations/oauth-state";

const config = readFurgonetkaConfig();
if (!config) {
  console.error("Set FURGONETKA_CLIENT_ID and FURGONETKA_CLIENT_SECRET in .env first.");
  process.exit(1);
}

const url = buildAuthorizeUrl(config, createOAuthState("furgonetka"));
console.log(`Environment: ${config.sandbox ? "sandbox" : "PRODUCTION"}`);
console.log(`Redirect URI (must match the OAuth application): ${config.redirectUri}`);
console.log(`\nOpen this link within ${oauthStateTtlMs / 60_000} minutes and approve access:\n`);
console.log(url);
