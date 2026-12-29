"use client";

import { ActionStatus } from "@/components/admin/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { BackLink } from "@/components/shop/BackLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { adminPaths } from "@/content/pl/admin";
import { adminProductsContent, productActionErrors } from "@/content/pl/admin-products";
import { productFormContent as content } from "@/content/pl/product-form";
import { restoreProduct } from "@/lib/admin/product-actions";

// Instead of the form, also right after "Usuń produkt": the way back is on the same page.
export function DeletedProduct({ id, name }: { id: string; name: string }) {
  const { message, messageRef, pending, run } = useAdminAction(productActionErrors);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <BackLink href={adminPaths.products} label={content.back} />
        <PageHeading size="panel" className="wrap-anywhere">
          {name}
        </PageHeading>
      </div>
      <Card className="flex flex-col items-start gap-4">
        <p role="status">{content.deletedNote}</p>
        <Button
          disabled={pending}
          onClick={() =>
            run(
              () => restoreProduct({ productId: id }),
              () => adminProductsContent.notices.restored(name),
            )
          }
        >
          {content.restore}
        </Button>
        <ActionStatus message={message} messageRef={messageRef} className="empty:hidden" />
      </Card>
    </div>
  );
}
