import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BundleForm } from "@/components/admin/promotions/BundleForm";
import { ScheduledSaleForm } from "@/components/admin/promotions/ScheduledSaleForm";
import { adminContent } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { promotionEditPath } from "@/lib/admin/promotion-paths";
import { getAdminPromotion } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { promotionIdSchema } from "@/lib/validation/promotion-forms";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(promotionFormContent.sale.editTitle) },
};

type EditPromotionPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function EditPromotionPage({ params, searchParams }: EditPromotionPageProps) {
  const id = promotionIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(promotionEditPath(id.data));
  const [found, query] = await Promise.all([getAdminPromotion(id.data), searchParams]);
  if (!found) notFound();
  const { promotion, choices } = found;
  const { values, ...saved } = promotion;
  const justAdded = firstValue(query.dodano) === "1";
  return values.kind === "BUNDLE" ? (
    <BundleForm promotion={{ ...saved, values }} choices={choices} justAdded={justAdded} />
  ) : (
    <ScheduledSaleForm promotion={{ ...saved, values }} choices={choices} justAdded={justAdded} />
  );
}
