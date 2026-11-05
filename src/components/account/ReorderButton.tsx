"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { accountContent } from "@/content/pl/account";
import { reorderAction } from "@/lib/account/actions";
import { setCartCount } from "@/lib/cart/use-cart-count";

const { orders, reorder, errors } = accountContent;

export function ReorderButton({ orderNumber }: { orderNumber: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; toCart: boolean } | null>(null);

  async function run() {
    setPending(true);
    setNotice(null);
    try {
      const result = await reorderAction(orderNumber);
      if (!result.ok) {
        setNotice({ text: errors[result.error], toCart: false });
        return;
      }
      setCartCount(result.itemCount);
      // Everything went in as ordered: straight to the cart.
      if (result.skipped.length === 0 && !result.clamped) {
        router.push("/koszyk");
        return;
      }
      const parts = [
        result.added > 0 ? reorder.added : reorder.nothing,
        result.skipped.length > 0 ? reorder.partial(result.skipped) : null,
        result.clamped ? reorder.clamped : null,
      ].filter(Boolean);
      setNotice({ text: parts.join(" "), toCart: result.added > 0 || result.clamped });
    } catch {
      setNotice({ text: errors.server_error, toCart: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button onClick={run} disabled={pending}>
        {pending ? orders.reordering : orders.reorder}
      </Button>
      {notice && (
        <div role="status" className="basis-full space-y-3 rounded-option bg-surface-2 p-4">
          <p>{notice.text}</p>
          {notice.toCart && (
            <ButtonLink href="/koszyk" variant="secondary" size="sm">
              {accountContent.reorder.goToCart}
            </ButtonLink>
          )}
        </div>
      )}
    </>
  );
}
