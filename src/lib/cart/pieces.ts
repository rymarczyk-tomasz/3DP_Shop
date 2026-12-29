import type { CartTotals } from "@/lib/types/cart";

export function countPieces({ lines }: Pick<CartTotals, "lines">): number {
  return lines.reduce((sum, { quantity }) => sum + quantity, 0);
}
