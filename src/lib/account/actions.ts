"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { accountPaths } from "@/content/pl/account";
import { authorizeUser, consumeAccountLimit } from "@/lib/account/guard";
import {
  createAddress,
  createCompany,
  makeDefault,
  removeSaved,
  SavedDataRejection,
  savePickupPoint,
  updateAddress,
  updateCompany,
  type SavedKind,
} from "@/lib/account/saved-data";
import { reorderIntoCart } from "@/lib/account/reorder";
import { getOrCreateCartId } from "@/lib/cart/cart-store";
import { countCartItems } from "@/lib/cart/cart-view";
import { ConsentType } from "@/generated/prisma/enums";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { legalDocumentVersions } from "@/lib/legal/versions";
import { configuredShippingProviderId, getShippingProvider } from "@/lib/shipping/registry";
import type { AccountActionResult, ReorderResult } from "@/lib/types/account";
import {
  addressInputSchema,
  companyInputSchema,
  pickupPointInputSchema,
  profileInputSchema,
  recordIdSchema,
} from "@/lib/validation/account";

// Every action: session → rate limit → Zod → a query scoped to the session's user id.

type Run = (userId: string) => Promise<void>;

async function guarded(purpose: string, path: string, run: Run): Promise<AccountActionResult> {
  const user = await authorizeUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (!(await consumeAccountLimit(purpose, user.id))) return { ok: false, error: "rate_limited" };
  try {
    await run(user.id);
  } catch (error) {
    if (error instanceof SavedDataRejection) return { ok: false, error: error.code };
    if (error instanceof InvalidInput) return { ok: false, error: "invalid_input" };
    if (error instanceof PickupPointMissing) return { ok: false, error: "pickup_point_not_found" };
    // Technical reason only: the input holds personal data.
    console.error(`account action ${purpose} failed`, error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
  revalidatePath(path);
  return { ok: true };
}

class InvalidInput extends Error {}
class PickupPointMissing extends Error {}

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new InvalidInput("invalid input");
  return result.data;
}

const pathOf: Record<SavedKind, string> = {
  address: accountPaths.addresses,
  pickup: accountPaths.addresses,
  company: accountPaths.details,
};

export async function saveAddressAction(
  id: string | null,
  input: unknown,
): Promise<AccountActionResult> {
  return guarded("address", accountPaths.addresses, async (userId) => {
    const data = parse(addressInputSchema, input);
    if (id === null) await createAddress(userId, data);
    else await updateAddress(userId, parse(recordIdSchema, id), data);
  });
}

export async function saveCompanyAction(
  id: string | null,
  input: unknown,
): Promise<AccountActionResult> {
  return guarded("company", accountPaths.details, async (userId) => {
    const data = parse(companyInputSchema, input);
    if (id === null) await createCompany(userId, data);
    else await updateCompany(userId, parse(recordIdSchema, id), data);
  });
}

// The point's name and address come from the broker, not from the browser.
export async function addPickupPointAction(input: unknown): Promise<AccountActionResult> {
  return guarded("pickup", accountPaths.addresses, async (userId) => {
    const { carrier, pointId } = parse(pickupPointInputSchema, input);
    const point = await getShippingProvider().getPickupPoint({ carrier, pointId });
    if (!point) throw new PickupPointMissing("pickup point not found");
    await savePickupPoint(userId, { carrier, provider: configuredShippingProviderId(), point });
  });
}

const kindSchema = z.enum(["address", "pickup", "company"]) satisfies z.ZodType<SavedKind>;

export async function removeSavedAction(kind: unknown, id: unknown): Promise<AccountActionResult> {
  const parsedKind = kindSchema.safeParse(kind);
  if (!parsedKind.success) return { ok: false, error: "invalid_input" };
  return guarded("remove", pathOf[parsedKind.data], async (userId) => {
    await removeSaved(parsedKind.data, userId, parse(recordIdSchema, id));
  });
}

export async function makeDefaultAction(kind: unknown, id: unknown): Promise<AccountActionResult> {
  const parsedKind = kindSchema.safeParse(kind);
  if (!parsedKind.success) return { ok: false, error: "invalid_input" };
  return guarded("default", pathOf[parsedKind.data], async (userId) => {
    await makeDefault(parsedKind.data, userId, parse(recordIdSchema, id));
  });
}

export async function saveProfileAction(input: unknown): Promise<AccountActionResult> {
  return guarded("profile", accountPaths.details, async (userId) => {
    const data = parse(profileInputSchema, input);
    await db.user.update({ where: { id: userId }, data: { name: data.name, phone: data.phone } });
  });
}

const orderNumberSchema = z.coerce.number().int().positive().max(2_147_483_647);

export async function reorderAction(orderNumber: unknown): Promise<ReorderResult> {
  const user = await authorizeUser();
  if (!user) return { ok: false, error: "unauthorized" };
  if (!(await consumeAccountLimit("reorder", user.id))) return { ok: false, error: "rate_limited" };
  const parsed = orderNumberSchema.safeParse(orderNumber);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  try {
    const cartId = await getOrCreateCartId();
    const outcome = await reorderIntoCart(user.id, parsed.data, cartId);
    if (!outcome.ok) return outcome;
    return { ...outcome, itemCount: await countCartItems(cartId) };
  } catch (error) {
    console.error("account reorder failed", error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}

// The newsletter switch: the account flag plus a Consent row as proof (docs/SECURITY.md, 1).
export async function setNewsletterAction(enabled: unknown): Promise<AccountActionResult> {
  if (typeof enabled !== "boolean") return { ok: false, error: "invalid_input" };
  return guarded("newsletter", accountPaths.settings, async (userId) => {
    await db.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { marketingConsent: enabled },
        select: { email: true },
      });
      await tx.consent.create({
        data: {
          type: ConsentType.NEWSLETTER,
          granted: enabled,
          documentVersion: legalDocumentVersions.newsletter,
          source: "account",
          userId,
          emailHmac: emailHmac(user.email),
        },
      });
    });
  });
}
