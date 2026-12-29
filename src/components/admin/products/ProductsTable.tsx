"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { HeadCell, TableHead } from "@/components/admin/Table";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { adminProductsContent, productActionErrors } from "@/content/pl/admin-products";
import {
  deleteProduct,
  restoreProduct,
  setProductAvailability,
  setProductSalesPaused,
  setProductVisibility,
} from "@/lib/admin/product-actions";
import { cn } from "@/lib/cn";
import type { AdminProductRow } from "@/lib/types/admin-products";
import { LeadTimeDialog } from "./LeadTimeDialog";
import { ProductRow } from "./ProductRow";

const { list, notices } = adminProductsContent;

// The list with its one-click changes. The page mounts it also without products, because it holds
// the result of the change that emptied the list. The result stays at the bottom of the screen, wherever the
// list is scrolled, and offers "Cofnij" after a product is deleted.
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
        <table role="table" className="block w-full xl:table">
          <caption className="sr-only">{list.caption}</caption>
          <TableHead role="rowgroup" className="hidden xl:table-header-group">
            <HeadCell>{list.product}</HeadCell>
            <HeadCell>{list.category}</HeadCell>
            <HeadCell>{list.price}</HeadCell>
            <HeadCell>{list.availability}</HeadCell>
            <HeadCell>{list.paused}</HeadCell>
            <HeadCell>{list.visible}</HeadCell>
            <HeadCell className="text-right">{list.actions}</HeadCell>
          </TableHead>
          <tbody
            role="rowgroup"
            // One change at a time. Not `disabled`, which would take the focus off the switch.
            aria-busy={pending}
            className={cn("block xl:table-row-group", pending && "pointer-events-none opacity-60")}
          >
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
          </tbody>
        </table>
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

      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center lg:pl-60",
          "px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))]",
        )}
      >
        <div
          className={cn(
            "flex max-w-full items-center gap-2 rounded-option border border-border-strong bg-surface",
            "px-4 py-1.5 shadow-lg",
            message && !leadTimeFor ? "pointer-events-auto" : "sr-only",
          )}
        >
          <ActionStatus
            message={leadTimeFor ? null : message}
            messageRef={messageRef}
            className="min-w-0 wrap-anywhere"
          />
          {message && undo && (
            <Button variant="secondary" size="sm" onClick={() => restore(undo)}>
              {notices.undo}
            </Button>
          )}
          {message && (
            <IconButton variant="ghost" label={notices.close} onClick={() => setMessage(null)}>
              <X aria-hidden className="size-5" />
            </IconButton>
          )}
        </div>
      </div>
    </>
  );
}
