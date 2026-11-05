"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { get, useForm, useWatch } from "react-hook-form";
import { CheckoutSummary, checkoutTotal } from "@/components/checkout/CheckoutSummary";
import { PickupPointPicker } from "@/components/checkout/PickupPointPicker";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { RadioCard } from "@/components/ui/RadioCard";
import { Switch } from "@/components/ui/Switch";
import {
  checkoutContent as content,
  checkoutDiscountRejections,
  checkoutErrors,
} from "@/content/pl/checkout";
import { legalPages } from "@/content/pl/legal";
import type { CheckoutPrefill } from "@/lib/account/checkout-prefill";
import { cartErrorMessage } from "@/lib/cart/messages";
import { setCartCount } from "@/lib/cart/use-cart-count";
import { placeOrder } from "@/lib/checkout/actions";
import type { CheckoutPaymentMethod, ShippingOption } from "@/lib/checkout/checkout-view";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import { orderPagePath } from "@/lib/orders/access-token";
import type { PickupPoint, PickupPointMapConfig } from "@/lib/shipping/types";
import type { CartTotals } from "@/lib/types/cart";
import type { CheckoutError } from "@/lib/types/checkout";
import { checkoutSchema, type CheckoutData, type CheckoutInput } from "@/lib/validation/checkout";

const formId = "checkout-form";
type Address = { street: string; postalCode: string; city: string };
const emptyAddress: Address = { street: "", postalCode: "", city: "" };

const paymentLabels: Record<CheckoutPaymentMethod, { label: string; description: string }> = {
  BLIK: content.payment.blik,
  ONLINE: content.payment.online,
  BANK_TRANSFER: content.payment.transfer,
};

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

function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-[28px] uppercase">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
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
  // Saved data of a signed-in customer, or null for a guest.
  prefill: CheckoutPrefill | null;
};

const savedLabel = (address: { label: string | null; street: string; city: string }) =>
  [address.label, `${address.street}, ${address.city}`].filter(Boolean).join(" – ");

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

export function CheckoutForm({
  totals,
  shippingOptions,
  paymentMethods,
  pickupPointMap,
  prefill,
}: CheckoutFormProps) {
  const firstShipping = shippingOptions[0];
  const savedAddresses = prefill?.addresses ?? [];
  const savedPoints = (prefill?.pickupPoints ?? []).filter(
    (saved) => saved.carrier === "INPOST_LOCKER",
  );
  const savedCompanies = prefill?.companies ?? [];
  const firstAddress = savedAddresses[0];
  const initialAddress: Address = firstAddress
    ? { street: firstAddress.street, postalCode: firstAddress.postalCode, city: firstAddress.city }
    : emptyAddress;
  const addressMemory = useRef<Address>(initialAddress);
  const blikMemory = useRef("");
  const [pickupPoint, setPickupPoint] = useState<PickupPoint | null>(savedPoints[0]?.point ?? null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [placed, setPlaced] = useState(false);
  const [typing, setTyping] = useState(false);
  const alertRef = useRef<HTMLParagraphElement>(null);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    control,
    formState: { errors, isSubmitting, isSubmitted },
  } = useForm<CheckoutInput, unknown, CheckoutData>({
    resolver: zodResolver(checkoutSchema),
    mode: "onTouched",
    defaultValues: {
      contact: prefill?.contact ?? { name: "", email: "", phone: "" },
      shipping: firstShipping?.needsPickupPoint
        ? { carrier: "INPOST_LOCKER", pickupPointId: savedPoints[0]?.point.id ?? "" }
        : {
            carrier: firstShipping?.carrier === "DPD" ? "DPD" : "INPOST_COURIER",
            address: initialAddress,
          },
      payment:
        paymentMethods[0] === "BLIK"
          ? { method: "BLIK", blikCode: "" }
          : ({ method: paymentMethods[0] ?? "BANK_TRANSFER" } as CheckoutInput["payment"]),
      invoice: { wantsInvoice: false },
      consents: { terms: false, privacy: false, newsletter: false },
      save: { address: false, pickupPoint: false, company: false },
    },
  });

  // Paths into the union shapes of shipping, payment and invoice.
  const error = (path: string): string | undefined =>
    (get(errors, path) as { message?: string } | undefined)?.message;
  const [carrier, method, wantsInvoice, consented] = useWatch({
    control,
    name: ["shipping.carrier", "payment.method", "invoice.wantsInvoice", "consents.terms"],
  });
  const selectedShipping = shippingOptions.find((option) => option.carrier === carrier) ?? null;
  const shippingGross = selectedShipping?.priceGross ?? null;
  const total = checkoutTotal(totals, shippingGross);
  const validateNow = { shouldValidate: isSubmitted };

  function chooseShipping(option: ShippingOption) {
    const current = getValues("shipping");
    if ("address" in current && current.address) {
      addressMemory.current = current.address as Address;
    }
    setValue(
      "shipping",
      option.needsPickupPoint
        ? { carrier: "INPOST_LOCKER", pickupPointId: pickupPoint?.id ?? "" }
        : { carrier: option.carrier as "INPOST_COURIER" | "DPD", address: addressMemory.current },
      validateNow,
    );
  }

  function choosePayment(next: CheckoutPaymentMethod) {
    const current = getValues("payment");
    if (current.method === "BLIK") {
      blikMemory.current = current.blikCode ?? "";
    }
    setValue(
      "payment",
      next === "BLIK" ? { method: "BLIK", blikCode: blikMemory.current } : { method: next },
      validateNow,
    );
  }

  function companyValues(id: string | undefined): CheckoutInput["invoice"] {
    const company = savedCompanies.find((saved) => saved.id === id);
    return company
      ? {
          wantsInvoice: true,
          nip: company.nip,
          companyName: company.companyName,
          address: { street: company.street, postalCode: company.postalCode, city: company.city },
        }
      : { wantsInvoice: true, nip: "", companyName: "", address: emptyAddress };
  }

  function toggleInvoice(checked: boolean) {
    setValue(
      "invoice",
      checked ? companyValues(savedCompanies[0]?.id) : { wantsInvoice: false },
      validateNow,
    );
  }

  function chooseSavedAddress(id: string) {
    const saved = savedAddresses.find((address) => address.id === id);
    if (!saved) return;
    const next = { street: saved.street, postalCode: saved.postalCode, city: saved.city };
    addressMemory.current = next;
    setValue("shipping.address", next, { shouldValidate: isSubmitted, shouldDirty: true });
  }

  function chooseSavedPoint(id: string) {
    const saved = savedPoints.find((entry) => entry.id === id);
    if (saved) selectPickupPoint(saved.point);
  }

  function selectPickupPoint(point: PickupPoint) {
    setPickupPoint(point);
    setValue(
      "shipping",
      { carrier: "INPOST_LOCKER", pickupPointId: point.id },
      { shouldValidate: true },
    );
  }

  function setConsent(checked: boolean) {
    setValue("consents.terms", checked, validateNow);
    setValue("consents.privacy", checked, validateNow);
  }

  // A server-side rejection appears next to the button; focus takes screen readers there.
  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      const result = await placeOrder(data);
      if (!result.ok) {
        setServerError(serverErrorMessage(result));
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

  const busy = isSubmitting || placed;
  const consentError = error("consents.terms") ?? error("consents.privacy");
  const submitLabel = busy ? content.summary.submitting : content.summary.submit;

  return (
    <form
      id={formId}
      aria-label={content.formLabel}
      onSubmit={onSubmit}
      noValidate
      onFocus={(event: FocusEvent<HTMLFormElement>) => setTyping(isTypingField(event.target))}
      onBlur={() => setTyping(false)}
      className={cn(
        "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]",
        // Keeps a focused field clear of the sticky header and the bottom bar.
        "[&_input]:scroll-mt-[calc(var(--sticky-offset)+1rem)] [&_input]:scroll-mb-32",
        "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0",
      )}
    >
      <div className="space-y-5">
        <Section title={content.contact.heading}>
          <div className="grid gap-4 md:grid-cols-3">
            <Input
              label={content.contact.name}
              autoComplete="name"
              enterKeyHint="next"
              error={error("contact.name")}
              {...register("contact.name")}
            />
            <Input
              label={content.contact.email}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="next"
              hint={content.contact.emailHint}
              error={error("contact.email")}
              {...register("contact.email")}
            />
            <Input
              label={content.contact.phone}
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              enterKeyHint="next"
              hint={content.contact.phoneHint}
              error={error("contact.phone")}
              {...register("contact.phone")}
            />
          </div>
        </Section>

        <Section title={content.delivery.heading}>
          <fieldset className="space-y-3">
            <legend className="sr-only">{content.delivery.heading}</legend>
            {shippingOptions.map((option) => (
              <RadioCard
                key={option.carrier}
                name="shipping-carrier"
                value={option.carrier}
                checked={carrier === option.carrier}
                onChange={() => chooseShipping(option)}
                label={option.name}
                description={option.description ?? undefined}
                aside={
                  <span className="font-display text-xl whitespace-nowrap">
                    {option.priceGross === 0 ? content.delivery.free : formatPLN(option.priceGross)}
                  </span>
                }
              />
            ))}
          </fieldset>
          {selectedShipping?.needsPickupPoint ? (
            <div className="space-y-3">
              {savedPoints.length > 1 && (
                <div className="sm:max-w-md">
                  <Select
                    label={content.saved.pickupPoint}
                    value={
                      savedPoints.find((saved) => saved.point.id === pickupPoint?.id)?.id ?? ""
                    }
                    onChange={(event) => chooseSavedPoint(event.target.value)}
                  >
                    <option value="" disabled>
                      {content.saved.choose}
                    </option>
                    {savedPoints.map((saved) => (
                      <option key={saved.id} value={saved.id}>
                        {saved.point.name}, {saved.point.address.city}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <PickupPointPicker
                carrier={selectedShipping.carrier}
                selected={pickupPoint}
                onSelect={selectPickupPoint}
                map={pickupPointMap}
                error={error("shipping.pickupPointId")}
              />
              {prefill && (
                <Checkbox
                  label={<span className="text-[15px]">{content.saved.savePickupPoint}</span>}
                  {...register("save.pickupPoint")}
                />
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {savedAddresses.length > 1 && (
                <div className="sm:max-w-md">
                  <Select
                    label={content.saved.address}
                    defaultValue={savedAddresses[0]?.id}
                    onChange={(event) => chooseSavedAddress(event.target.value)}
                  >
                    {savedAddresses.map((address) => (
                      <option key={address.id} value={address.id}>
                        {savedLabel(address)}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="grid gap-4 md:grid-cols-[2fr_1fr_1.5fr]">
                <Input
                  label={content.delivery.street}
                  autoComplete="shipping street-address"
                  enterKeyHint="next"
                  error={error("shipping.address.street")}
                  {...register("shipping.address.street")}
                />
                <Input
                  label={content.delivery.postalCode}
                  autoComplete="shipping postal-code"
                  enterKeyHint="next"
                  placeholder="00-000"
                  error={error("shipping.address.postalCode")}
                  {...register("shipping.address.postalCode")}
                />
                <Input
                  label={content.delivery.city}
                  autoComplete="shipping address-level2"
                  enterKeyHint="next"
                  error={error("shipping.address.city")}
                  {...register("shipping.address.city")}
                />
              </div>
              {prefill && (
                <Checkbox
                  label={<span className="text-[15px]">{content.saved.saveAddress}</span>}
                  {...register("save.address")}
                />
              )}
            </div>
          )}
        </Section>

        <Section title={content.payment.heading}>
          <fieldset className="grid gap-3 md:grid-cols-3">
            <legend className="sr-only">{content.payment.heading}</legend>
            {paymentMethods.map((option) => (
              <RadioCard
                key={option}
                name="payment-method"
                value={option}
                checked={method === option}
                onChange={() => choosePayment(option)}
                label={paymentLabels[option].label}
                description={paymentLabels[option].description}
              />
            ))}
          </fieldset>
          {method === "BLIK" && (
            <div className="sm:max-w-xs">
              <Input
                label={content.payment.blikCode}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                hint={content.payment.blikHint}
                error={error("payment.blikCode")}
                className="font-mono tracking-[0.3em]"
                {...register("payment.blikCode", {
                  onChange: (event) => {
                    event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
                  },
                })}
              />
            </div>
          )}
        </Section>

        <Section
          title={content.invoice.heading}
          aside={
            <Switch
              label={content.invoice.toggle}
              checked={wantsInvoice}
              onCheckedChange={toggleInvoice}
            />
          }
        >
          {wantsInvoice && savedCompanies.length > 1 && (
            <div className="sm:max-w-md">
              <Select
                label={content.saved.company}
                defaultValue={savedCompanies[0]?.id}
                onChange={(event) =>
                  setValue("invoice", companyValues(event.target.value), validateNow)
                }
              >
                {savedCompanies.map((company) => (
                  <option key={company.id} value={company.id}>
                    {company.companyName} ({company.nip})
                  </option>
                ))}
              </Select>
            </div>
          )}
          {wantsInvoice && (
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label={content.invoice.nip}
                inputMode="numeric"
                autoComplete="off"
                placeholder="0000000000"
                error={error("invoice.nip")}
                {...register("invoice.nip")}
              />
              <Input
                label={content.invoice.companyName}
                autoComplete="organization"
                error={error("invoice.companyName")}
                {...register("invoice.companyName")}
              />
              <Input
                label={content.invoice.street}
                autoComplete="billing street-address"
                error={error("invoice.address.street")}
                {...register("invoice.address.street")}
              />
              <div className="grid grid-cols-[1fr_1.5fr] gap-4">
                <Input
                  label={content.invoice.postalCode}
                  autoComplete="billing postal-code"
                  placeholder="00-000"
                  error={error("invoice.address.postalCode")}
                  {...register("invoice.address.postalCode")}
                />
                <Input
                  label={content.invoice.city}
                  autoComplete="billing address-level2"
                  error={error("invoice.address.city")}
                  {...register("invoice.address.city")}
                />
              </div>
            </div>
          )}
          {wantsInvoice && prefill && (
            <Checkbox
              label={<span className="text-[15px]">{content.saved.saveCompany}</span>}
              {...register("save.company")}
            />
          )}
        </Section>
      </div>

      <CheckoutSummary totals={totals} shippingGross={shippingGross}>
        <div className="space-y-1">
          <Checkbox
            checked={consented}
            onChange={(event) => setConsent(event.target.checked)}
            aria-invalid={consentError ? true : undefined}
            aria-describedby={consentError ? "consent-error" : undefined}
            label={
              <span className="text-[15px]">
                {content.summary.consentBefore}
                <Link
                  href={legalPages.terms.path}
                  target="_blank"
                  className="font-semibold text-accent-text underline underline-offset-4"
                >
                  {content.summary.terms}
                </Link>
                {content.summary.consentMiddle}
                <Link
                  href={legalPages.privacy.path}
                  target="_blank"
                  className="font-semibold text-accent-text underline underline-offset-4"
                >
                  {content.summary.privacy}
                </Link>
              </span>
            }
          />
          {consentError && (
            <p id="consent-error" className="text-sm text-danger">
              {consentError}
            </p>
          )}
          <Checkbox
            label={<span className="text-[15px]">{content.summary.newsletter}</span>}
            {...register("consents.newsletter")}
          />
        </div>

        {serverError && (
          <p
            ref={alertRef}
            role="alert"
            tabIndex={-1}
            className="rounded-option bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {serverError}
          </p>
        )}

        {/* Phones use the bottom bar instead. */}
        <div className="hidden lg:block">
          <Button type="submit" size="lg" disabled={busy} className="w-full">
            {submitLabel}
          </Button>
        </div>
      </CheckoutSummary>

      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface lg:hidden",
          "px-[max(1rem,env(safe-area-inset-left))] pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
          typing && "hidden",
        )}
      >
        <div className="mx-auto flex max-w-xl items-center gap-4">
          <p className="flex flex-col leading-tight">
            <span className="text-sm text-muted">{content.summary.totalLabel}</span>
            <span className="font-display text-2xl">{formatPLN(total)}</span>
          </p>
          <Button type="submit" disabled={busy} className="flex-1">
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
