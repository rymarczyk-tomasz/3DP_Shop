"use client";

import { DownloadButton } from "@/components/ui/DownloadButton";
import { adminOrdersContent } from "@/content/pl/admin-orders";
import { adminFailures } from "@/content/pl/admin";
import type { OrderStatus } from "@/generated/prisma/enums";

// Downloads the orders of the open tab. A client component, because the texts hold a function.
export function ExportOrdersButton({ status }: { status?: OrderStatus }) {
  return (
    <DownloadButton
      url="/api/admin/orders/export"
      body={{ status }}
      errors={adminFailures}
      texts={adminOrdersContent.export}
    />
  );
}
