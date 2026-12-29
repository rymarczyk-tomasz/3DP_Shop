import { db, type DbClient } from "@/lib/db";
import { EmailConfigError } from "@/lib/email/errors";
import {
  companyDetailsKey,
  companyDetailsSchema,
  contactDetailsKey,
  contactDetailsSchema,
  infoBarTextKey,
  infoBarTextSchema,
  newOrderEmailsKey,
  newOrderEmailsSchema,
  notificationEmailsKey,
  notificationEmailsSchema,
  producerDetailsKey,
  producerDetailsSchema,
  type ShopDetails,
} from "./shop-details";
import { readSetting } from "./store-settings";

// Pages read the cached getShopDetails() (src/lib/catalog/cached.ts).
export async function fetchShopDetails(client: DbClient = db): Promise<ShopDetails> {
  return {
    company: await readSetting(companyDetailsKey, companyDetailsSchema, client),
    contact: (await readSetting(contactDetailsKey, contactDetailsSchema, client)) ?? {
      email: null,
      phone: null,
    },
    infoBarText: await readSetting(infoBarTextKey, infoBarTextSchema, client),
    producer: await readSetting(producerDetailsKey, producerDetailsSchema, client),
  };
}

export async function sendsNewOrderEmails(client: DbClient = db): Promise<boolean> {
  return (await readSetting(newOrderEmailsKey, newOrderEmailsSchema, client)) ?? true;
}

// Where the shop's own e-mails go: the addresses from the panel, or the one in .env before the
// owner enters any.
export async function notificationRecipients(): Promise<string[]> {
  const saved = await readSetting(notificationEmailsKey, notificationEmailsSchema);
  if (saved) return saved;
  const fallback = process.env.ADMIN_NOTIFY_EMAIL?.trim();
  if (!fallback) throw new EmailConfigError("ADMIN_NOTIFY_EMAIL is not set");
  return [fallback];
}
