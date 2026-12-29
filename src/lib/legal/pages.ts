import { getDeliveryNotice, getShopDetails } from "@/lib/catalog/cached";
import type { TemplateFacts } from "./documents";

// What the templates of the legal and contact pages are filled with, from the cache.
export async function templateFacts(): Promise<TemplateFacts> {
  const [{ company, contact }, { freeShippingThresholdGross }] = await Promise.all([
    getShopDetails(),
    getDeliveryNotice(),
  ]);
  return { company, contact, freeShippingThresholdGross };
}
