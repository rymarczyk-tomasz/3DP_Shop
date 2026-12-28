import type { Metadata } from "next";
import { DiscountCodeForm } from "@/components/admin/promotions/DiscountCodeForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { listScopeChoices } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(promotionFormContent.code.addTitle) },
};

export default async function NewDiscountCodePage() {
  await requireAdmin(adminPaths.newDiscountCode);
  return <DiscountCodeForm discountCode={null} choices={await listScopeChoices()} />;
}
