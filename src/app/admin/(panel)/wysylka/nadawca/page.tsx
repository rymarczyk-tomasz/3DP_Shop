import type { Metadata } from "next";
import { SenderForm } from "@/components/admin/shipping/SenderForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { shippingFormContent } from "@/content/pl/shipping-form";
import { getSenderForm } from "@/lib/admin/shipping-settings";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(shippingFormContent.sender.title) },
};

export default async function AdminSenderPage() {
  await requireAdmin(adminPaths.sender);
  return <SenderForm {...await getSenderForm()} />;
}
