"use server";

import { headers } from "next/headers";
import { ProductStatus } from "@/generated/prisma/enums";
import { findCartId, getOrCreateCartId } from "@/lib/cart/cart-store";
import { countCartItems, loadCartView, pruneCart } from "@/lib/cart/cart-view";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { consumeRateLimit, consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { CartActionResult, DiscountActionResult } from "@/lib/types/cart";
import {
  addToCartSchema,
  discountCodeSchema,
  removeFromCartSchema,
  updateCartQuantitySchema,
} from "@/lib/validation/cart";

const fifteenMinutes = 15 * 60 * 1000;
const codeAttemptsPerCart: RateLimitRule = { limit: 10, windowMs: fifteenMinutes };
const codeAttemptsPerIp: RateLimitRule = { limit: 30, windowMs: fifteenMinutes };
// Against scripts only. Many customers can share one address of a mobile network, so both are far
// above what people do.
const changesPerIp: RateLimitRule = { limit: 300, windowMs: fifteenMinutes };
const newCartsPerIp: RateLimitRule = { limit: 100, windowMs: 60 * 60 * 1000 };

async function isWithinIpLimit(purpose: string, rule: RateLimitRule): Promise<boolean> {
  const ip = clientIpFrom(await headers());
  return !ip || (await consumeRateLimit(`cart:${purpose}:${hmacSha256(ip)}`, rule)).allowed;
}

type PurchasableCheck =
  { ok: true; maxQuantity: number } | { ok: false; error: "not_found" | "sales_paused" };

async function checkPurchasable(productId: string): Promise<PurchasableCheck> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { status: true, deletedAt: true, salesPaused: true, maxQuantityPerOrder: true },
  });
  if (!product || product.status !== ProductStatus.ACTIVE || product.deletedAt) {
    return { ok: false, error: "not_found" };
  }
  if (product.salesPaused) {
    return { ok: false, error: "sales_paused" };
  }
  return { ok: true, maxQuantity: product.maxQuantityPerOrder };
}

async function finish(cartId: string): Promise<CartActionResult> {
  await pruneCart(cartId);
  return { ok: true, itemCount: await countCartItems(cartId) };
}

export async function addToCart(input: unknown): Promise<CartActionResult> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "invalid_input" };
  }
  if (!(await isWithinIpLimit("change", changesPerIp))) {
    return { ok: false, error: "rate_limited" };
  }
  const { productId, quantity } = parsed.data;

  const product = await checkPurchasable(productId);
  if (!product.ok) {
    return product;
  }

  // Every new guest cart is a row that stays for 30 days.
  if (!(await findCartId()) && !(await isWithinIpLimit("new", newCartsPerIp))) {
    return { ok: false, error: "rate_limited" };
  }
  const cartId = await getOrCreateCartId();
  const existing = await db.cartItem.findUnique({
    where: { cartId_productId: { cartId, productId } },
    select: { quantity: true },
  });
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > product.maxQuantity) {
    return { ok: false, error: "quantity_limit", maxQuantity: product.maxQuantity };
  }

  await db.cartItem.upsert({
    where: { cartId_productId: { cartId, productId } },
    create: { cartId, productId, quantity },
    update: { quantity: nextQuantity },
  });
  return finish(cartId);
}

export async function updateCartQuantity(input: unknown): Promise<CartActionResult> {
  const parsed = updateCartQuantitySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "invalid_input" };
  }
  if (!(await isWithinIpLimit("change", changesPerIp))) {
    return { ok: false, error: "rate_limited" };
  }
  const { productId, quantity } = parsed.data;

  const cartId = await findCartId();
  if (!cartId) {
    return { ok: false, error: "empty_cart" };
  }
  const product = await checkPurchasable(productId);
  if (!product.ok) {
    return product;
  }
  if (quantity > product.maxQuantity) {
    return { ok: false, error: "quantity_limit", maxQuantity: product.maxQuantity };
  }

  const { count } = await db.cartItem.updateMany({
    where: { cartId, productId },
    data: { quantity },
  });
  if (count === 0) {
    return { ok: false, error: "not_found" };
  }
  await getOrCreateCartId();
  return finish(cartId);
}

export async function removeFromCart(input: unknown): Promise<CartActionResult> {
  const parsed = removeFromCartSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "invalid_input" };
  }
  if (!(await isWithinIpLimit("change", changesPerIp))) {
    return { ok: false, error: "rate_limited" };
  }

  const cartId = await findCartId();
  if (!cartId) {
    return { ok: false, error: "empty_cart" };
  }
  await db.cartItem.deleteMany({ where: { cartId, productId: parsed.data.productId } });
  await getOrCreateCartId();
  return finish(cartId);
}

export async function applyDiscountCode(input: unknown): Promise<DiscountActionResult> {
  const cartId = await findCartId();
  if (!cartId) {
    return { ok: false, error: "empty_cart" };
  }

  // Counted before validation, so guessing malformed codes costs attempts too.
  const ip = clientIpFrom(await headers());
  const limit = await consumeRateLimits([
    { key: `discount-code:cart:${cartId}`, rule: codeAttemptsPerCart },
    ...(ip ? [{ key: `discount-code:ip:${hmacSha256(ip)}`, rule: codeAttemptsPerIp }] : []),
  ]);
  if (!limit.allowed) {
    return { ok: false, error: "rate_limited" };
  }

  const parsed = discountCodeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "rejected", reason: "unknown", minCartGross: null };
  }
  const { code } = parsed.data;

  const { totals } = await loadCartView(cartId, { discountCode: code });
  if (totals.lines.length === 0) {
    return { ok: false, error: "empty_cart" };
  }
  const { discount } = totals;
  if (discount?.status === "rejected") {
    return {
      ok: false,
      error: "rejected",
      reason: discount.reason,
      minCartGross: discount.minCartGross,
    };
  }
  if (discount?.status !== "applied") {
    return { ok: false, error: "rejected", reason: "unknown", minCartGross: null };
  }

  // One code per order: a new code replaces the previous one.
  await db.cart.update({ where: { id: cartId }, data: { discountCode: code } });
  await getOrCreateCartId();
  return finish(cartId);
}

export async function removeDiscountCode(): Promise<CartActionResult> {
  if (!(await isWithinIpLimit("change", changesPerIp))) {
    return { ok: false, error: "rate_limited" };
  }
  const cartId = await findCartId();
  if (!cartId) {
    return { ok: false, error: "empty_cart" };
  }
  await db.cart.update({ where: { id: cartId }, data: { discountCode: null } });
  await getOrCreateCartId();
  return finish(cartId);
}
