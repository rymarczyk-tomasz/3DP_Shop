// Stage 5 connects this to the cart. The count stays client-side so the shop layout never reads
// cookies and catalogue pages can remain static.
export function useCartCount(): number {
  return 0;
}
