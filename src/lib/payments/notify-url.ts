import { siteUrl } from "@/lib/seo/site";

// Where the operator sends payment notifications. Defaults to the public site address. A local
// run can point it elsewhere: a tunnel for the P24 sandbox (stage 7), or the app port directly
// in Playwright, where the site itself sits behind an HTTPS proxy with a throwaway certificate.
export function paymentNotifyUrl(
  providerId: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const base = (env.PAYMENT_NOTIFY_BASE_URL || siteUrl).replace(/\/$/, "");
  return `${base}/api/webhooks/payments/${providerId}`;
}
