"use client";

import { useState } from "react";
import { ActionToast } from "@/components/admin/ActionToast";
import { CardTable } from "@/components/admin/CardTable";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { adminProductsContent, productActionErrors } from "@/content/pl/admin-products";
import {
  deleteProduct,
  restoreProduct,
  setProductAvailability,
  setProductSalesPaused,
  setProductVisibility,
} from "@/lib/admin/product-actions";
import type { AdminProductRow } from "@/lib/types/admin-products";
import { LeadTimeDialog } from "./LeadTimeDialog";
import { ProductRow } from "./ProductRow";

const { list, notices } = adminProductsContent;

const columns = [
  list.product,
  list.category,
  list.price,
  list.availability,
  list.paused,
  list.visible,
  list.actions,
];

// The list with its one-click changes. The page mounts it also without products, because it holds
// the result of the change that emptied the list, with "Cofnij" after a product is deleted.
export function ProductsTable({ products }: { products: readonly AdminProductRow[] }) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction(productActionErrors);
  const [leadTimeFor, setLeadTimeFor] = useState<AdminProductRow | null>(null);
  const [undo, setUndo] = useState<{ id: string; name: string } | null>(null);

  // Every new action takes away the "Cofnij" of the previous one.
  const start: typeof run = (call, onSuccess) => {
    if (pending) return;
    setUndo(null);
    run(call, onSuccess);
  };

  function switchAvailability(
    { id: productId, name }: AdminProductRow,
    availability: AdminProductRow["availability"],
    // Only when it was just typed in. The days on the screen may be out of date, and the ones
    // saved on the product stay.
    leadTimeDays?: number,
  ) {
    start(
      () =>
        setProductAvailability({
          productId,
          availability,
          leadTimeDays,
        }),
      () => {
        setLeadTimeFor(null);
        return notices.availability(
          name,
          list.availabilityValue(availability, leadTimeDays ?? null),
        );
      },
    );
  }

  function toggleAvailability(product: AdminProductRow) {
    const next = product.availability === "READY" ? "MADE_TO_ORDER" : "READY";
    if (next === "MADE_TO_ORDER" && product.leadTimeDays === null) {
      setMessage(null);
      setLeadTimeFor(product);
      return;
    }
    switchAvailability(product, next);
  }

  function restore({ id: productId, name }: { id: string; name: string }) {
    start(
      () => restoreProduct({ productId }),
      () => notices.restored(name),
    );
  }

  return (
    <>
      {products.length > 0 && (
        <CardTable caption={list.caption} columns={columns} pending={pending}>
          {products.map((product) => {
            const { id: productId, name } = product;
            return (
              <ProductRow
                key={productId}
                product={product}
                onAvailability={() => toggleAvailability(product)}
                onPause={(paused) =>
                  start(
                    () => setProductSalesPaused({ productId, paused }),
                    () => (paused ? notices.paused(name) : notices.resumed(name)),
                  )
                }
                onVisibility={(visible) =>
                  start(
                    () => setProductVisibility({ productId, visible }),
                    () => (visible ? notices.shown(name) : notices.hidden(name)),
                  )
                }
                onDelete={() =>
                  start(
                    () => deleteProduct({ productId }),
                    () => {
                      setUndo({ id: productId, name });
                      return notices.deleted(name);
                    },
                  )
                }
                onRestore={() => restore(product)}
              />
            );
          })}
        </CardTable>
      )}

      {leadTimeFor && (
        <LeadTimeDialog
          productName={leadTimeFor.name}
          onSubmit={(days) => switchAvailability(leadTimeFor, "MADE_TO_ORDER", days)}
          onClose={() => setLeadTimeFor(null)}
          pending={pending}
          message={message}
        />
      )}

      <ActionToast
        message={leadTimeFor ? null : message}
        messageRef={messageRef}
        onClose={() => setMessage(null)}
      >
        {undo && (
          <Button variant="secondary" size="sm" onClick={() => restore(undo)}>
            {notices.undo}
          </Button>
        )}
      </ActionToast>
    </>
  );
}
