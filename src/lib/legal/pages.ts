import { getDeliveryNotice, getShopDetails } from "@/lib/catalog/cached";
import { cookieContent } from "@/content/pl/cookies";
import { readAnalyticsConfig } from "@/lib/analytics/config";
import type { TemplateFacts } from "./documents";

// What the templates of the legal and contact pages are filled with, from the cache.
export async function templateFacts(): Promise<TemplateFacts> {
  const [{ company, contact }, { freeShippingThresholdGross }] = await Promise.all([
    getShopDetails(),
    getDeliveryNotice(),
  ]);
  const analytics = readAnalyticsConfig();
  return {
    company,
    contact,
    freeShippingThresholdGross,
    analytics: analytics && cookieContent.services[analytics.provider],
  };
}
