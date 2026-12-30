import { z } from "zod";
import { db, type DbClient } from "@/lib/db";
import { readSetting } from "./store-settings";

// The two switches of /admin/ustawienia/opinie. Both are off until a lawyer has seen the texts
// (docs/LEGAL-TODO.md, point 15).

export const reviewsKey = "reviews";

export const reviewSettingsSchema = z.object({
  // When reviews were last switched on; null while they are off. An order whose request was due
  // before that moment never gets one, so the switch does not mail the customers of old orders.
  enabledSince: z.iso.datetime().nullable(),
  // The box at the checkout. Apart from the reviews, so consents can be collected before those start.
  collectConsent: z.boolean(),
});

export type ReviewSettings = { enabledSince: Date | null; collectConsent: boolean };

export async function fetchReviewSettings(client: DbClient = db): Promise<ReviewSettings> {
  const saved = await readSetting(reviewsKey, reviewSettingsSchema, client);
  return {
    enabledSince: saved?.enabledSince ? new Date(saved.enabledSince) : null,
    collectConsent: saved?.collectConsent ?? false,
  };
}

export async function reviewsEnabled(client: DbClient = db): Promise<boolean> {
  return (await fetchReviewSettings(client)).enabledSince !== null;
}
