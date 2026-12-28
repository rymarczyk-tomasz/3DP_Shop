import type { UseFormReturn } from "react-hook-form";
import type { CheckoutPrefill } from "@/lib/account/checkout-prefill";
import type { CheckoutData, CheckoutInput } from "@/lib/validation/checkout";

// The one checkout form, shared by its sections.
export type CheckoutForm = UseFormReturn<CheckoutInput, unknown, CheckoutData>;

export type SavedAddresses = CheckoutPrefill["addresses"];
export type SavedPoints = CheckoutPrefill["pickupPoints"];
export type SavedCompanies = CheckoutPrefill["companies"];

export type Address = { street: string; postalCode: string; city: string };

// The address part of a saved address or company, or empty fields when there is none.
export function addressOf(saved: Address | undefined): Address {
  return {
    street: saved?.street ?? "",
    postalCode: saved?.postalCode ?? "",
    city: saved?.city ?? "",
  };
}
