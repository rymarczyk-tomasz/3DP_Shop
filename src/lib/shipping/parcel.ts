import { ParcelSize } from "@/generated/prisma/enums";
import type { Parcel } from "@/lib/shipping/types";

// A product without a weight counts as this much. Each one is reported, because a wrong weight
// means a surcharge from the carrier.
export const defaultItemWeightGrams = 500;

const sizeOrder: readonly ParcelSize[] = [ParcelSize.A, ParcelSize.B, ParcelSize.C];

export type ParcelWarning = { sku: string; reason: "missing_weight" | "missing_product" };

export type ParcelItem = {
  sku: string;
  quantity: number;
  product: { parcelSize: ParcelSize; weightGrams: number | null } | null;
};

// Size of the largest product, weight of all of them.
export function computeParcel(items: readonly ParcelItem[]): {
  parcel: Parcel;
  warnings: ParcelWarning[];
} {
  const warnings: ParcelWarning[] = [];
  let size: ParcelSize = ParcelSize.A;
  let weightGrams = 0;
  for (const item of items) {
    if (!item.product) {
      warnings.push({ sku: item.sku, reason: "missing_product" });
    } else if (item.product.weightGrams === null) {
      warnings.push({ sku: item.sku, reason: "missing_weight" });
    }
    const productSize = item.product?.parcelSize ?? ParcelSize.A;
    if (sizeOrder.indexOf(productSize) > sizeOrder.indexOf(size)) {
      size = productSize;
    }
    weightGrams += (item.product?.weightGrams ?? defaultItemWeightGrams) * item.quantity;
  }
  return { parcel: { size, weightGrams }, warnings };
}
