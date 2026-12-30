"use server";

import { cookies, headers } from "next/headers";
import { confirmAdmin, confirmationLimit } from "@/lib/admin/confirm-admin";
import { saveHomeHero } from "@/lib/admin/home-hero";
import { publishLegalDocument, saveLegalDraft } from "@/lib/admin/legal-documents";
import { saveMaintenance } from "@/lib/admin/maintenance";
import { saveReviewsSettings } from "@/lib/admin/reviews";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { accountEnding, saveBankAccount, saveSettings } from "@/lib/admin/settings";
import { confirmAdminEmailChange, requestAdminEmailChange } from "@/lib/auth/admin-email-change";
import { authEmails } from "@/lib/auth/emails";
import { getSession } from "@/lib/auth/session";
import { adminSessionMaxAgeMs } from "@/lib/auth/session-rules";
import { adminPaths } from "@/content/pl/admin";
import { db } from "@/lib/db";
import { EmailConfigError } from "@/lib/email/errors";
import { absoluteUrl } from "@/lib/seo/site";
import { notificationRecipients } from "@/lib/settings/shop-details-store";
import { previewCookie } from "@/lib/shop-closed";
import { settingsActionRefusals, type SettingsActionResult } from "@/lib/types/admin-settings";
import { updateHomeHeroSchema } from "@/lib/validation/home-hero-form";
import { updateMaintenanceSchema } from "@/lib/validation/maintenance-form";
import { updateReviewsSchema } from "@/lib/validation/reviews-form";
import {
  adminEmailFormSchema,
  confirmAdminEmailSchema,
  publishLegalSchema,
  saveLegalDraftSchema,
  updateBankAccountSchema,
  updateSettingsSchema,
} from "@/lib/validation/settings-form";

const runSettingsAction = catalogActionRunner(settingsActionRefusals);

// Whether everyone got the e-mail. Each in a message of their own, so nobody sees the others'
// addresses. A change that is already saved never fails because of one.
async function sendToEach(
  recipients: Iterable<string>,
  send: (to: string) => Promise<unknown>,
): Promise<boolean> {
  const results = await Promise.allSettled([...new Set(recipients)].map(send));
  const failed = results.filter(({ status }) => status === "rejected").length;
  if (failed > 0) console.error(`Security notification failed for ${failed} recipient(s)`);
  return failed === 0;
}

async function adminEmailOf(id: string): Promise<string> {
  return (await db.user.findUniqueOrThrow({ where: { id }, select: { email: true } })).email;
}

// Null when the addresses cannot be read. Without any the admin alone hears about a change.
async function shopRecipients(): Promise<string[] | null> {
  try {
    return await notificationRecipients();
  } catch (error) {
    return error instanceof EmailConfigError ? [] : null;
  }
}

export async function updateSettings(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction(
    "settings-update",
    updateSettingsSchema,
    input,
    async ({ version, settings }, actor) => {
      // With the address from .env, when the panel had none.
      const former = (await shopRecipients()) ?? [];
      const { recipientsChanged, ...saved } = await saveSettings(version, settings, actor);
      // These addresses get copies of messages to customers, so nobody adds one unnoticed.
      if (recipientsChanged) {
        const admin = await adminEmailOf(actor.actorId);
        await sendToEach([admin, ...former], authEmails.recipientsChanged);
      }
      return saved;
    },
  );
}

export async function updateHomeHero(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction("home-hero-update", updateHomeHeroSchema, input, (data, actor) =>
    saveHomeHero(data.version, data.hero, actor),
  );
}

export async function updateMaintenance(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction(
    "maintenance-update",
    updateMaintenanceSchema,
    input,
    async (data, actor) => {
      const { version, previewKey } = await saveMaintenance(data.version, data.maintenance, actor);
      if (previewKey) {
        // Whoever closes the shop still sees it, before the proxy hands out the same cookie.
        const { name, value, options } = previewCookie(previewKey);
        (await cookies()).set(name, value, { ...options, maxAge: adminSessionMaxAgeMs / 1000 });
      }
      // Nothing in the cached catalogue depends on it, so only the panel is read again.
      return { changed: false, version };
    },
  );
}

export async function updateReviewsSettings(
  input: unknown,
): SettingsActionResult<{ version: string }> {
  return runSettingsAction(
    "reviews-settings-update",
    updateReviewsSchema,
    input,
    // The product pages show the reviews, or stop showing them.
    async ({ version, reviews }, actor) => ({
      ...(await saveReviewsSettings(version, reviews, actor)),
      changed: true,
    }),
  );
}

export async function updateBankAccount(
  input: unknown,
): SettingsActionResult<{ version: string; notified: boolean }> {
  return runSettingsAction(
    "bank-account-update",
    updateBankAccountSchema,
    input,
    async ({ version, account, confirmation }, actor) => {
      await confirmAdmin(actor.actorId, confirmation);
      const saved = await saveBankAccount(version, account, actor);
      const others = await shopRecipients();
      const ending = account && accountEnding(account.accountNumber);
      const sent = await sendToEach([await adminEmailOf(actor.actorId), ...(others ?? [])], (to) =>
        authEmails.bankAccountChanged(to, ending),
      );
      return { ...saved, notified: sent && others !== null };
    },
    confirmationLimit,
  );
}

export async function requestAdminEmail(
  input: unknown,
): SettingsActionResult<{ changed: boolean }> {
  return runSettingsAction(
    "admin-email-request",
    adminEmailFormSchema,
    input,
    async ({ email, ...confirmation }, actor) => {
      await confirmAdmin(actor.actorId, confirmation);
      const { token, oldEmail } = await requestAdminEmailChange(email, actor);
      // The current address first: nobody gets a link before its owner is warned.
      await authEmails.adminEmailRequested(oldEmail, email);
      await authEmails.confirmAdminEmail(
        email,
        // After #, so the token never reaches a server log, a referrer or the sign-in address.
        absoluteUrl(`${adminPaths.adminEmailConfirm}#token=${token}`),
      );
      return { changed: false };
    },
    confirmationLimit,
  );
}

export async function confirmAdminEmail(
  input: unknown,
): SettingsActionResult<{ changed: boolean; notified: boolean }> {
  return runSettingsAction(
    "admin-email-confirm",
    confirmAdminEmailSchema,
    input,
    async ({ token }, actor) => {
      const session = await getSession(await headers());
      if (!session) throw new Error("The session ended during the action");
      const { oldEmail, newEmail } = await confirmAdminEmailChange(
        token,
        session.session.id,
        actor,
      );
      const notified = await sendToEach([oldEmail, newEmail], (to) =>
        authEmails.adminEmailChanged(to, newEmail),
      );
      return { changed: false, notified };
    },
  );
}

export async function updateLegalDraft(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction(
    "legal-draft-update",
    saveLegalDraftSchema,
    input,
    ({ kind, version, document }, actor) => {
      // The schema refuses an empty document.
      if (!document.content) throw new Error("Empty document");
      return saveLegalDraft(kind, version, document.content.rich, actor);
    },
  );
}

export async function publishLegal(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction("legal-publish", publishLegalSchema, input, ({ kind, version }, actor) =>
    publishLegalDocument(kind, version, actor),
  );
}
