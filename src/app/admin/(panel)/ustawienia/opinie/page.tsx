import type { Metadata } from "next";
import { ReviewsSettingsForm } from "@/components/admin/settings/ReviewsSettingsForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { adminReviewsContent } from "@/content/pl/admin-reviews";
import { getReviewsForm } from "@/lib/admin/reviews";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(adminReviewsContent.settings.title) },
};

export default async function AdminReviewsSettingsPage() {
  await requireAdmin(adminPaths.reviewsSettings);
  return <ReviewsSettingsForm {...await getReviewsForm()} />;
}
