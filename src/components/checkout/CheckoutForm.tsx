"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CheckoutSummary, checkoutTotal } from "@/components/checkout/CheckoutSummary";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import {
  checkoutContent as content,
  checkoutDiscountRejections,
  checkoutErrors,
} from "@/content/pl/checkout";
import type { CheckoutPrefill } from "@/lib/account/checkout-prefill";
import { countPieces } from "@/lib/cart/pieces";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import { placeOrder } from "@/lib/checkout/actions";
import type { ShippingOption } from "@/lib/checkout/checkout-view";
import { unavailableChoice } from "@/lib/checkout/unavailable-choice";
import { cn } from "@/lib/cn";
import { orderPagePath } from "@/lib/orders/order-path";
import type { CheckoutPaymentMethod } from "@/lib/payments/payment-methods";
import type { PickupPointMapConfig } from "@/lib/shipping/types";
import type { AcceptedVersions } from "@/lib/legal/store";
import type { CartTotals } from "@/lib/types/cart";
import type { CheckoutError, CheckoutErrorCode } from "@/lib/types/checkout";
import { checkoutSchema, type CheckoutData, type CheckoutInput } from "@/lib/validation/checkout";
import { ConsentFields } from "./sections/ConsentFields";
import { ContactSection } from "./sections/ContactSection";
import { addressOf } from "./sections/form";
import { InvoiceSection } from "./sections/InvoiceSection";
import { MobileSubmitBar } from "./sections/MobileSubmitBar";
import { PaymentSection } from "./sections/PaymentSection";
import { ShippingSection } from "./sections/ShippingSection";

const formId = "checkout-form";

function serverErrorMessage(result: CheckoutError): string {
  const base = checkoutErrors[result.error];
  const reason = result.discountReason;
  if (!reason) return base;
  const detail =
    reason === "first_order_only" || reason === "customer_limit"
      ? checkoutDiscountRejections[reason]
      : cartErrorMessage({ ok: false, error: "rejected", reason, minCartGross: null });
  return `${detail} ${base}`;
}

// Text fields bring up the iPhone keyboard, which pushes fixed elements up. The bottom bar
// steps aside while one has focus.
function isTypingField(target: EventTarget): boolean {
  return (
    target instanceof HTMLElement &&
    target.matches("input:not([type=radio]):not([type=checkbox]), textarea, select")
  );
}

type CheckoutFormProps = {
  totals: CartTotals;
  shippingOptions: ShippingOption[];
  paymentMethods: CheckoutPaymentMethod[];
  pickupPointMap: PickupPointMapConfig | null;
  // The versions behind the links next to the consent.
  legalVersions: AcceptedVersions;
  asksReviewConsent: boolean;
  // Saved data of a signed-in customer, or null for a guest.
  prefill: CheckoutPrefill | null;
};

// Lets the cart and checkout point back to this order if the customer leaves the payment page
// with "back" (src/app/api/orders/pending/route.ts). Best effort: the order page link in the
// confirmation e-mail stays the main way back.
async function rememberPendingOrder(accessToken: string) {
  try {
    await fetch("/api/orders/pending", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: accessToken }),
    });
  } catch {
    // Nothing to do: the payment goes on without the reminder.
  }
}

// The order already exists when the customer goes to the operator, so the checkout must not
// stay in the history: replace() swaps it for the payment page. "Back" from the operator then
// opens the cart, where the pending order banner links to the order. A page restored from the
// back-forward cache would show the checkout as it was, so it reloads from the server instead.
function leaveForPayment(paymentUrl: string) {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload();
  });
  window.location.replace(paymentUrl);
}

// What the shop changed while the form was open.
const changedInShop = new Set<CheckoutErrorCode>([
  "total_changed",
  "terms_changed",
  "shipping_unavailable",
  "pickup_points_unavailable",
  "payment_unavailable",
]);

export function CheckoutForm({
  totals,
  shippingOptions,
  paymentMethods,
  pickupPointMap,
  legalVersions,
  asksReviewConsent,
  prefill,
}: CheckoutFormProps) {
  const availableShipping = shippingOptions.filter((option) => option.available);
  const firstShipping = availableShipping[0];
  const savedAddresses = prefill?.addresses ?? [];
  const savedPoints = (prefill?.pickupPoints ?? []).filter(
    (saved) => saved.carrier === "INPOST_LOCKER",
  );
  const savedCompanies = prefill?.companies ?? [];
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);
  const [typing, setTyping] = useState(false);
  const typingEnd = useRef<number>(undefined);
  // The bottom bar comes back a moment later: at once it would slide under a tap that has just
  // taken the focus from a field, and swallow it.
  function trackTyping(isTyping: boolean) {
    window.clearTimeout(typingEnd.current);
    if (isTyping) setTyping(true);
    else typingEnd.current = window.setTimeout(() => setTyping(false), 300);
  }
  const alertRef = useRef<HTMLParagraphElement>(null);

  const form = useForm<CheckoutInput, unknown, CheckoutData>({
    resolver: zodResolver(checkoutSchema),
    mode: "onTouched",
    defaultValues: {
      contact: prefill?.contact ?? { name: "", email: "", phone: "" },
      shipping: firstShipping?.needsPickupPoint
        ? { carrier: "INPOST_LOCKER", pickupPointId: savedPoints[0]?.point.id ?? "" }
        : {
            carrier: firstShipping?.carrier === "DPD" ? "DPD" : "INPOST_COURIER",
            address: addressOf(savedAddresses[0]),
          },
      payment:
        paymentMethods[0] === "BLIK"
          ? { method: "BLIK", blikCode: "" }
          : ({ method: paymentMethods[0] ?? "BANK_TRANSFER" } as CheckoutInput["payment"]),
      invoice: { wantsInvoice: false },
      consents: { terms: false, privacy: false, newsletter: false, reviewRequest: false },
      save: { address: false, pickupPoint: false, company: false },
    },
  });

  const { isSubmitting } = form.formState;
  const carrier = useWatch({ control: form.control, name: "shipping.carrier" });
  const selectedShipping = availableShipping.find((option) => option.carrier === carrier) ?? null;
  const shippingGross = selectedShipping?.priceGross ?? null;
  const total = checkoutTotal(totals, shippingGross);

  // A server-side rejection appears next to the button; focus takes screen readers there.
  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  // The box was ticked for the earlier texts, whatever made the page load new ones.
  const { setValue } = form;
  const versions = `${legalVersions.terms}/${legalVersions.privacy}`;
  const tickedVersions = useRef(versions);
  useEffect(() => {
    if (tickedVersions.current === versions) return;
    tickedVersions.current = versions;
    setValue("consents.terms", false);
    setValue("consents.privacy", false);
  }, [versions, setValue]);

  const submit = form.handleSubmit(async (data) => {
    setServerError(null);
    try {
      const result = await placeOrder({
        ...data,
        shown: { totalGross: total, pieces: countPieces(totals), legal: legalVersions },
      });
      if (!result.ok) {
        setServerError(serverErrorMessage(result));
        // Shows the new amount or the methods that are left next to the message; the filled fields
        // stay.
        if (changedInShop.has(result.error)) router.refresh();
        return;
      }
      setPlaced(true);
      setCartCount(0);
      if (data.payment.method !== "BANK_TRANSFER") {
        await rememberPendingOrder(result.accessToken);
      }
      if (result.payment.kind === "redirect") {
        leaveForPayment(result.payment.url);
      } else {
        // A full load, not router.replace(): after a client-side switch WebKit kept the
        // checkout's robots tag next to the order page's one.
        window.location.replace(orderPagePath(result.accessToken));
      }
    } catch {
      setServerError(checkoutErrors.server_error);
    }
  });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const { shipping, payment } = form.getValues();
    const unavailable = unavailableChoice(
      { carrier: shipping.carrier, payment: payment.method },
      { carriers: availableShipping.map((option) => option.carrier), payments: paymentMethods },
    );
    if (!unavailable) return void submit(event);
    event.preventDefault();
    setServerError(checkoutErrors[unavailable]);
    // Also when the same message is already there.
    alertRef.current?.focus();
  }

  const busy = isSubmitting || placed;
  const submitLabel = busy ? content.summary.submitting : content.summary.submit;

  return (
    <form
      id={formId}
      aria-label={content.formLabel}
      onSubmit={onSubmit}
      noValidate
      onFocus={(event: FocusEvent<HTMLFormElement>) => trackTyping(isTypingField(event.target))}
      onBlur={() => trackTyping(false)}
      className={cn(
        "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]",
        // Keeps a focused field clear of the sticky header and the bottom bar.
        "[&_input]:scroll-mt-[calc(var(--sticky-offset)+1rem)] [&_input]:scroll-mb-32",
        "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0",
      )}
    >
      <div className="space-y-5">
        <ContactSection form={form} />
        <ShippingSection
          form={form}
          options={shippingOptions}
          selected={selectedShipping}
          pickupPointMap={pickupPointMap}
          savedAddresses={savedAddresses}
          savedPoints={savedPoints}
          canSave={prefill !== null}
        />
        <PaymentSection form={form} methods={paymentMethods} />
        <InvoiceSection form={form} savedCompanies={savedCompanies} canSave={prefill !== null} />
      </div>

      <CheckoutSummary totals={totals} shippingGross={shippingGross}>
        <ConsentFields
          form={form}
          isGuest={prefill === null}
          asksReviewConsent={asksReviewConsent}
        />

        {serverError && (
          <FormAlert tone="error" ref={alertRef} tabIndex={-1}>
            {serverError}
          </FormAlert>
        )}

        {/* Phones use the bottom bar instead. */}
        <div className="hidden lg:block">
          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {submitLabel}
          </Button>
        </div>
      </CheckoutSummary>

      <MobileSubmitBar total={total} label={submitLabel} disabled={busy} hidden={typing} />
    </form>
  );
}
