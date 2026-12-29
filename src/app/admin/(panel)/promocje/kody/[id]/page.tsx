import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DiscountCodeForm } from "@/components/admin/promotions/DiscountCodeForm";
import { adminContent } from "@/content/pl/admin";
import { promotionFormContent } from "@/content/pl/promotion-forms";
import { discountCodeEditPath } from "@/lib/admin/promotion-paths";
import { getAdminDiscountCode } from "@/lib/admin/promotions";
import { requireAdmin } from "@/lib/auth/session";
import { firstValue, type SearchParams } from "@/lib/search-params";
import { promotionIdSchema } from "@/lib/validation/promotion-forms";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(promotionFormContent.code.editTitle) },
};

type EditDiscountCodePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

export default async function EditDiscountCodePage({
  params,
  searchParams,
}: EditDiscountCodePageProps) {
  const id = promotionIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  await requireAdmin(discountCodeEditPath(id.data));
  const [found, query] = await Promise.all([getAdminDiscountCode(id.data), searchParams]);
  if (!found) notFound();
  return <DiscountCodeForm {...found} justAdded={firstValue(query.dodano) === "1"} />;
}
