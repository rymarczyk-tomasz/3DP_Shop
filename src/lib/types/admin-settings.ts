import type { LegalDocumentKind } from "@/generated/prisma/enums";
import type { AdminActionResult } from "@/lib/types/admin";
import type { RichText } from "@/lib/types/rich-text";
import type { HomeHeroFormInput } from "@/lib/validation/home-hero-form";
import type { MaintenanceFormInput } from "@/lib/validation/maintenance-form";
import type { ReviewsFormData } from "@/lib/validation/reviews-form";
import type { SettingsFormInput } from "@/lib/validation/settings-form";

export const settingsActionRefusals = [
  "settings_changed",
  // The password or the 2FA code; which one is not said.
  "not_confirmed",
  "email_taken",
  "same_email",
  "invalid_token",
  "placeholders_left",
  "nothing_to_publish",
  // Removed after a day, because the form was not saved.
  "photo_missing",
] as const;
export type SettingsActionRefusal = (typeof settingsActionRefusals)[number];

export type SettingsActionResult<T> = Promise<AdminActionResult<T, SettingsActionRefusal>>;

export type AdminSettingsForm = { version: string; values: SettingsFormInput };

export type AdminHomeHeroForm = { version: string; values: HomeHeroFormInput };

export type AdminMaintenanceForm = {
  version: string;
  values: MaintenanceFormInput;
  // Null while the shop is not closed in the panel.
  previewUrl: string | null;
  // SHOP_CLOSED_KEY closes the shop, whatever the switch says.
  closedByServer: boolean;
};

export type AdminReviewsForm = { version: string; values: ReviewsFormData };

export type BankAccountInput = { recipient: string; accountNumber: string; bankName: string };

export type AdminBankAccount = {
  version: string;
  // Null while there is none, so the checkout has no bank transfer.
  account: BankAccountInput | null;
};

export type AdminLegalDocument = {
  kind: LegalDocumentKind;
  version: string;
  content: RichText;
  // Something was saved after the last published version.
  hasDraft: boolean;
  published: { id: string; version: string; publishedAt: Date }[];
};
