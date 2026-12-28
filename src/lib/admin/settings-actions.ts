"use server";

import { headers } from "next/headers";
import { confirmAdmin, confirmationLimit } from "@/lib/admin/confirm-admin";
import { publishLegalDocument, saveLegalDraft } from "@/lib/admin/legal-documents";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { accountEnding, saveBankAccount, saveSettings } from "@/lib/admin/settings";
import { confirmAdminEmailChange, requestAdminEmailChange } from "@/lib/auth/admin-email-change";
import { authEmails } from "@/lib/auth/emails";
import { getSession } from "@/lib/auth/session";
import { adminPaths } from "@/content/pl/admin";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/seo/site";
import { notificationRecipients } from "@/lib/settings/shop-details-store";
import { settingsActionRefusals, type SettingsActionResult } from "@/lib/types/admin-settings";
import {
  adminEmailFormSchema,
  confirmAdminEmailSchema,
  publishLegalSchema,
  saveLegalDraftSchema,
  updateBankAccountSchema,
  updateSettingsSchema,
} from "@/lib/validation/settings-form";

const runSettingsAction = catalogActionRunner(settingsActionRefusals);

// Whether an e-mail went out. A change that is already saved never fails because of one.
const delivered = (sending: Promise<unknown>) =>
  sending.then(
    () => true,
    () => false,
  );

export async function updateSettings(input: unknown): SettingsActionResult<{ version: string }> {
  return runSettingsAction(
    "settings-update",
    updateSettingsSchema,
    input,
    ({ version, settings }, actor) => saveSettings(version, settings, actor),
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
      const notify = async () => {
        const admin = await db.user.findUniqueOrThrow({
          where: { id: actor.actorId },
          select: { email: true },
        });
        // The admin hears about it even when the notification addresses are wrong.
        const others = await notificationRecipients().catch(() => []);
        const ending = account && accountEnding(account.accountNumber);
        await authEmails.bankAccountChanged([...new Set([admin.email, ...others])], ending);
      };
      return { ...saved, notified: await delivered(notify()) };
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
        absoluteUrl(`${adminPaths.adminEmailConfirm}?token=${token}`),
      );
      return { changed: false };
    },
    confirmationLimit,
  );
}

export async function confirmAdminEmail(
  input: unknown,
): SettingsActionResult<{ changed: boolean }> {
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
      for (const address of [oldEmail, newEmail]) {
        await delivered(authEmails.adminEmailChanged(address, newEmail));
      }
      return { changed: false };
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
