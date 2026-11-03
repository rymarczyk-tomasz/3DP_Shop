export type MergeableItem = { productId: string; quantity: number };

export type MergeableCart = { items: readonly MergeableItem[]; discountCode: string | null };

// Joins a guest cart into the account cart at sign-in (wired up in stage 8). Quantities add up
// and stop at the product's limit. Products missing from maxQuantities are no longer for sale
// and drop out. The account cart keeps its own code; otherwise the guest code carries over and
// is checked again when the cart is shown.
export function mergeCarts(
  account: MergeableCart,
  guest: MergeableCart,
  maxQuantities: ReadonlyMap<string, number>,
): { items: MergeableItem[]; discountCode: string | null } {
  const quantities = new Map<string, number>();
  for (const item of [...account.items, ...guest.items]) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }

  const items: MergeableItem[] = [];
  for (const [productId, quantity] of quantities) {
    const max = maxQuantities.get(productId);
    if (max === undefined || max < 1) continue;
    items.push({ productId, quantity: Math.min(quantity, max) });
  }

  return { items, discountCode: account.discountCode ?? guest.discountCode };
}
