import type { PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import type { AdminActionResult } from "@/lib/types/admin";
import type {
  IntegrationId,
  SenderFormInput,
  ShippingFormInput,
} from "@/lib/validation/shipping-form";

export type AdminShippingForm = {
  // The state on the screen; see saveShippingSettings().
  version: string;
  values: ShippingFormInput;
  // What decides whether customers can order, next to the switches. Null: the broker did not say.
  brokerCarriers: ShippingCarrier[] | null;
  operatorMethods: PaymentMethod[];
  hasBankAccount: boolean;
};

export type AdminSenderForm = { version: string; values: SenderFormInput };

export const shippingActionRefusals = ["settings_changed", "point_not_found"] as const;
export type ShippingActionRefusal = (typeof shippingActionRefusals)[number];

export type ShippingActionResult<T> = Promise<AdminActionResult<T, ShippingActionRefusal>>;

export type IntegrationState =
  // Keys are set (and the account is connected, where that is a separate step).
  | "ready"
  | "missing"
  | "not_connected"
  | "reconnect"
  // Built in a later stage.
  | "planned";

export type IntegrationStatus = {
  id: IntegrationId;
  state: IntegrationState;
  // Null when the integration has no such choice or no keys.
  mode: "sandbox" | "production" | null;
  // Names of the variables to set in .env, never their values.
  missing: string[];
  // The shop runs on the built-in mock instead.
  mocked: boolean;
};

export const connectionTestOutcomes = [
  "ok",
  "not_configured",
  "wrong_keys",
  "not_connected",
  "reauth_required",
  "no_answer",
] as const;
export type ConnectionTestOutcome = (typeof connectionTestOutcomes)[number];

export type ConnectionTest = {
  outcome: ConnectionTestOutcome;
  // Delivery methods that are switched on, but that the account at the broker does not have.
  unsupported: string[];
};
