import { createHash } from "node:crypto";
import { z } from "zod";
import { safeEqual } from "@/lib/crypto";

// Tracking notification (docs/FURGONETKA.md, "Webhook"). Furgonetka sends one per account, about
// a minute after a change, for the latest state only.

// Furgonetka counts a delivery as failed unless the body is exactly this.
export const furgonetkaWebhookAck = { status: "OK" } as const;

const scalar = z.union([z.string(), z.number()]).transform(String);

export const furgonetkaWebhookSchema = z.object({
  package_id: scalar,
  package_no: scalar.catch(""),
  partner_order_id: scalar.nullable().catch(""),
  tracking: z.object({
    state: z.string(),
    description: z.string().catch(""),
    datetime: z.string().catch(""),
    branch: z.string().nullable().catch(""),
  }),
  control: z.string().min(1),
});

export type FurgonetkaWebhook = z.infer<typeof furgonetkaWebhookSchema>;

// md5 over the fields as sent and the account's webhook token, no separators. A checksum, not
// a signature: the state it carries is only a hint, read again from the API before use.
export function furgonetkaWebhookControl(
  payload: Omit<FurgonetkaWebhook, "control">,
  token: string,
) {
  const { tracking } = payload;
  return createHash("md5")
    .update(
      [
        payload.package_id,
        payload.package_no,
        payload.partner_order_id ?? "",
        tracking.state,
        tracking.description,
        tracking.datetime,
        tracking.branch ?? "",
        token,
      ].join(""),
    )
    .digest("hex");
}

export function isFurgonetkaWebhookValid(payload: FurgonetkaWebhook, token: string): boolean {
  return safeEqual(payload.control.toLowerCase(), furgonetkaWebhookControl(payload, token));
}
