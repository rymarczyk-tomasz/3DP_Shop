import type { AuditActor } from "@/lib/admin/audit";
import { recordAudit } from "@/lib/admin/audit";
import { changedFields } from "@/lib/admin/catalog-save";
import { checkSettingsVersion } from "@/lib/admin/settings-version";
import { allegroRatingKey, allegroRatingSchema } from "@/lib/catalog/settings";
import { db, type DbClient } from "@/lib/db";
import { bankTransferDetailsKey, formatAccountNumber } from "@/lib/payments/bank-transfer";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import {
  companyDetailsKey,
  contactDetailsKey,
  formatPhone,
  infoBarTextKey,
  newOrderEmailsKey,
  notificationEmailsKey,
  notificationEmailsSchema,
  producerDetailsKey,
} from "@/lib/settings/shop-details";
import { fetchShopDetails, sendsNewOrderEmails } from "@/lib/settings/shop-details-store";
import {
  lockSettingsForChange,
  readSetting,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import type {
  AdminBankAccount,
  AdminSettingsForm,
  BankAccountInput,
} from "@/lib/types/admin-settings";
import type { SettingsFormData } from "@/lib/validation/settings-form";

// Reading and saving /admin/ustawienia and the bank account.

async function readSettings(client: DbClient) {
  return {
    ...(await fetchShopDetails(client)),
    allegro: await readSetting(allegroRatingKey, allegroRatingSchema, client),
    notificationEmails:
      (await readSetting(notificationEmailsKey, notificationEmailsSchema, client)) ?? [],
    newOrderEmails: await sendsNewOrderEmails(client),
  };
}

export async function getSettingsForm(): Promise<AdminSettingsForm> {
  const saved = await db.$transaction((tx) => readSettings(tx), {
    isolationLevel: "RepeatableRead",
  });
  const { company, contact, infoBarText, producer, allegro, notificationEmails, newOrderEmails } =
    saved;
  return {
    version: settingsVersion(saved),
    values: {
      company: {
        name: company?.name ?? "",
        nip: company?.nip ?? "",
        regon: company?.regon ?? "",
        address: {
          street: company?.street ?? "",
          postalCode: company?.postalCode ?? "",
          city: company?.city ?? "",
        },
      },
      contactEmail: contact.email ?? "",
      contactPhone: contact.phone ? formatPhone(contact.phone) : "",
      infoBarText: infoBarText ?? "",
      producer: {
        name: producer?.name ?? "",
        address: {
          street: producer?.street ?? "",
          postalCode: producer?.postalCode ?? "",
          city: producer?.city ?? "",
        },
        email: producer?.email ?? "",
      },
      allegro: {
        score: allegro ? String(allegro.score).replace(".", ",") : "",
        count: allegro ? String(allegro.count) : "",
      },
      notificationEmails: notificationEmails.join("\n"),
      newOrderEmails,
    },
  };
}

// The address is a group of its own only in the form.
const withAddress = <Address extends object, Details extends object>({
  address,
  ...details
}: Details & { address: Address }) => ({ ...details, ...address });

export function saveSettings(
  version: string,
  data: SettingsFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string; recipientsChanged: boolean }> {
  const {
    company,
    contactEmail,
    contactPhone,
    infoBarText,
    producer,
    allegro,
    notificationEmails,
    newOrderEmails,
  } = data;
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await readSettings(tx);
    checkSettingsVersion(before, version);

    await writeSetting(tx, companyDetailsKey, company && withAddress(company));
    const contact = { email: contactEmail, phone: contactPhone };
    await writeSetting(tx, contactDetailsKey, contactEmail || contactPhone ? contact : null);
    await writeSetting(tx, infoBarTextKey, infoBarText);
    await writeSetting(tx, producerDetailsKey, producer && withAddress(producer));
    await writeSetting(tx, allegroRatingKey, allegro);
    await writeSetting(
      tx,
      notificationEmailsKey,
      notificationEmails.length > 0 ? notificationEmails : null,
    );
    await writeSetting(tx, newOrderEmailsKey, newOrderEmails);

    const after = await readSettings(tx);
    // Addresses, phones and names are personal data, so the log only names what changed.
    const changed = changedFields(Object.keys(after) as (keyof typeof after)[], before, after);
    await recordAudit(tx, actor, {
      action: "store_settings.update",
      entityType: "StoreSetting",
      entityId: "store",
      after: { changedFields: changed },
    });
    return {
      changed: true,
      version: settingsVersion(after),
      recipientsChanged: changed.includes("notificationEmails"),
    };
  });
}

// The end of an account number is enough to recognise it.
export const accountEnding = (accountNumber: string) => accountNumber.slice(-4);

export async function getBankAccount(): Promise<AdminBankAccount> {
  const saved = await getBankTransferDetails();
  return {
    version: settingsVersion(saved),
    account: saved && { ...saved, bankName: saved.bankName ?? "" },
  };
}

// Called only after the password and the 2FA code (confirmAdmin).
export function saveBankAccount(
  version: string,
  account: (Omit<BankAccountInput, "bankName"> & { bankName: string | null }) | null,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await getBankTransferDetails(tx);
    checkSettingsVersion(before, version);
    await writeSetting(
      tx,
      bankTransferDetailsKey,
      account && {
        recipient: account.recipient,
        accountNumber: formatAccountNumber(account.accountNumber),
        ...(account.bankName ? { bankName: account.bankName } : {}),
      },
    );
    const after = await getBankTransferDetails(tx);
    const ending = (details: typeof after) => ({
      accountEnding: details && accountEnding(details.accountNumber),
    });
    await recordAudit(tx, actor, {
      action: after ? "bank_account.update" : "bank_account.remove",
      entityType: "StoreSetting",
      entityId: bankTransferDetailsKey,
      before: ending(before),
      after: ending(after),
    });
    return { changed: true, version: settingsVersion(after) };
  });
}
