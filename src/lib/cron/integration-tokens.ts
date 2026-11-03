import { render } from "@react-email/render";
import { integrationsContent } from "@/content/pl/integrations";
import { mailer } from "@/lib/email/mailer";
import { AdminNoticeEmail } from "@/lib/email/order-emails";
import type { FurgonetkaAuth } from "@/lib/integrations/furgonetka/auth";
import { getFurgonetkaAuth, furgonetkaTokenStore } from "@/lib/integrations/furgonetka";
import { FurgonetkaAuthError } from "@/lib/integrations/furgonetka/oauth";
import type { TokenStore } from "@/lib/integrations/token-store";
import { consumeRateLimit } from "@/lib/rate-limit";

const day = 24 * 60 * 60 * 1000;

// Refreshing normally keeps the authorization alive, so getting this close to the end means
// refreshes have been failing or the cron job has not run.
export const reauthWarningMs = 14 * day;

const alertOncePerDay = { limit: 1, windowMs: day };

async function alertAdmin(): Promise<boolean> {
  const limit = await consumeRateLimit("alert:integration-reauth:furgonetka", alertOncePerDay);
  if (!limit.allowed) {
    return false;
  }
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) {
    console.error("[cron] Furgonetka needs reconnecting, but ADMIN_NOTIFY_EMAIL is not set");
    return false;
  }
  const { subject, body } = integrationsContent.alerts.furgonetkaReauth;
  const element = AdminNoticeEmail({ subject, body });
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  await mailer.send({ to, subject, html, text });
  return true;
}

// Daily job (docs/ARCHITECTURE.md, section 9): refreshes integration tokens before they expire
// and e-mails the admin when the owner has to approve access again.
export async function refreshIntegrationTokens(
  now: Date,
  deps: { auth?: FurgonetkaAuth | null; store?: TokenStore; alert?: () => Promise<boolean> } = {},
): Promise<Record<string, number>> {
  const store = deps.store ?? furgonetkaTokenStore();
  const status = await store.status();
  if (!status) {
    return { connected: 0, refreshed: 0, alerted: 0 };
  }
  const auth = deps.auth === undefined ? getFurgonetkaAuth() : deps.auth;
  const alert = deps.alert ?? alertAdmin;

  let refreshed = false;
  let failed = false;
  if (!auth) {
    console.error("[cron] Furgonetka tokens are stored, but the application keys are missing");
    failed = true;
  } else {
    try {
      refreshed = (await auth.ensureFresh(now)).refreshed;
    } catch (error) {
      if (!(error instanceof FurgonetkaAuthError)) {
        throw error;
      }
      console.warn(`[cron] ${error.message}`);
      // A network hiccup is retried tomorrow; a revoked or wrong key needs the owner now.
      failed = error.reason !== "provider_error" || status.accessExpiresAt <= now;
    }
  }

  const nearEnd = status.refreshExpiresAt.getTime() - now.getTime() <= reauthWarningMs;
  const alerted = (failed || (nearEnd && !refreshed)) && (await alert());
  return { connected: 1, refreshed: refreshed ? 1 : 0, alerted: alerted ? 1 : 0 };
}
