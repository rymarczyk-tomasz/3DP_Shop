import type { Metadata } from "next";
import { BundleForm } from "@/components/admin/promotions/BundleForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { listScopeChoices } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(promotionFormContent.bundle.addTitle) },
};

export default async function NewBundlePage() {
  await requireAdmin(adminPaths.newBundle);
  return <BundleForm promotion={null} choices={await listScopeChoices()} />;
}
