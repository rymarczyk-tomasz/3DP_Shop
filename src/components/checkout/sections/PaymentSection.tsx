import { useRef } from "react";
import { useWatch } from "react-hook-form";
import { Input } from "@/components/ui/Input";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { checkoutContent } from "@/content/pl/checkout";
import type { CheckoutPaymentMethod } from "@/lib/payments/payment-methods";
import { fieldErrorOf } from "@/lib/form-field";
import type { CheckoutForm } from "./form";

const { payment: content } = checkoutContent;

const paymentLabels: Record<CheckoutPaymentMethod, { label: string; description: string }> = {
  BLIK: content.blik,
  ONLINE: content.online,
  BANK_TRANSFER: content.transfer,
};

type PaymentSectionProps = { form: CheckoutForm; methods: CheckoutPaymentMethod[] };

export function PaymentSection({ form, methods }: PaymentSectionProps) {
  const { control, setValue, getValues, register, formState } = form;
  const { errors, isSubmitted } = formState;
  const method = useWatch({ control, name: "payment.method" });
  // The typed code, kept for switching back to BLIK.
  const blikMemory = useRef("");

  function choosePayment(next: CheckoutPaymentMethod) {
    const current = getValues("payment");
    if (current.method === "BLIK") {
      blikMemory.current = current.blikCode ?? "";
    }
    setValue(
      "payment",
      next === "BLIK" ? { method: "BLIK", blikCode: blikMemory.current } : { method: next },
      { shouldValidate: isSubmitted },
    );
  }

  return (
    <SectionCard title={content.heading} className="space-y-5">
      <fieldset className="grid gap-3 md:grid-cols-3">
        <legend className="sr-only">{content.heading}</legend>
        {methods.map((option) => (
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
      {method === "BLIK" && methods.includes(method) && (
        <div className="sm:max-w-xs">
          <Input
            label={content.blikCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            hint={content.blikHint}
            error={fieldErrorOf(errors, "payment.blikCode")}
            className="font-mono tracking-[0.3em]"
            {...register("payment.blikCode", {
              onChange: (event) => {
                event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
              },
            })}
          />
        </div>
      )}
    </SectionCard>
  );
}
