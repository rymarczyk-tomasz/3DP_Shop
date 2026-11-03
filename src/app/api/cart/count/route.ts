import { findCartId } from "@/lib/cart/cart-store";
import { countCartItems } from "@/lib/cart/cart-view";

// The header badge reads this, so the shop layout never reads cookies and stays static.
export async function GET() {
  const count = await countCartItems(await findCartId());
  return Response.json({ count }, { headers: { "Cache-Control": "no-store" } });
}
