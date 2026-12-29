import type { Metadata } from "next";
import { ScheduledSaleForm } from "@/components/admin/promotions/ScheduledSaleForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { listScopeChoices } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(promotionFormContent.sale.addTitle) },
};

export default async function NewScheduledSalePage() {
  await requireAdmin(adminPaths.newScheduledSale);
  return <ScheduledSaleForm promotion={null} choices={await listScopeChoices()} />;
}
