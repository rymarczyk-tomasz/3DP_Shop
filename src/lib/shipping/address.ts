import type { PostalAddress } from "@/lib/shipping/types";

// One line for a stored address snapshot. null when the snapshot is incomplete.
export function formatAddress(address: Partial<PostalAddress> | null | undefined): string | null {
  if (!address?.street || !address.postalCode || !address.city) {
    return null;
  }
  return `${address.street}, ${address.postalCode} ${address.city}`;
}
