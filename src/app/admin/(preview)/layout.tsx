import type { ReactNode } from "react";
import { ShopFrame } from "@/components/shop/ShopFrame";
import { adminPaths } from "@/content/pl/admin";
import { requireAdmin } from "@/lib/auth/session";

// Pages of the panel that look like the shop. Without the question about cookies and analytics:
// nobody measures the admin.
export default async function AdminPreviewLayout({ children }: { children: ReactNode }) {
  await requireAdmin(adminPaths.dashboard);
  return <ShopFrame>{children}</ShopFrame>;
}
