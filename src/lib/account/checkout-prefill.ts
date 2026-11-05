import {
  listAddresses,
  listCompanies,
  listPickupPoints,
  type SavedAddress,
  type SavedCompany,
  type SavedPickup,
} from "@/lib/account/saved-data";
import { db } from "@/lib/db";

// What the checkout fills in for a signed-in customer (docs/REQUIREMENTS.md, "Kasa"). Defaults
// come first in each list.
export type CheckoutPrefill = {
  contact: { name: string; email: string; phone: string };
  addresses: SavedAddress[];
  pickupPoints: SavedPickup[];
  companies: SavedCompany[];
};

export async function loadCheckoutPrefill(userId: string): Promise<CheckoutPrefill | null> {
  const [user, addresses, pickupPoints, companies] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { name: true, email: true, phone: true } }),
    listAddresses(userId),
    listPickupPoints(userId),
    listCompanies(userId),
  ]);
  if (!user) return null;
  return {
    contact: { name: user.name, email: user.email, phone: user.phone ?? "" },
    addresses,
    pickupPoints,
    companies,
  };
}
