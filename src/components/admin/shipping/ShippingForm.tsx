"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { shippingActionErrors, shippingFormContent as content } from "@/content/pl/shipping-form";
import { PaymentMethod } from "@/generated/prisma/enums";
import { updateShippingSettings } from "@/lib/admin/shipping-actions";
import { fieldProps } from "@/lib/form-field";
import { checkoutPaymentMethods, usablePaymentMethods } from "@/lib/payments/payment-methods";
import type { AdminShippingForm } from "@/lib/types/admin-shipping";
import {
  shippingFormSchema,
  type ShippingFormData,
  type ShippingFormInput,
} from "@/lib/validation/shipping-form";
import { ShippingMethodsSection } from "./ShippingMethodsSection";

type ShippingFormProps = {
  settings: AdminShippingForm;
  // Under the payment methods: what is not a part of the form.
  children: ReactNode;
};

export function ShippingForm({ settings, children }: ShippingFormProps) {
  const { version, values, brokerCarriers, operatorMethods, hasBankAccount } = settings;
  const form = useForm<ShippingFormInput, unknown, ShippingFormData>({
    resolver: zodResolver(shippingFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const save = useSaveForm({
    form,
    version,
    errors: shippingActionErrors,
    staleRefusal: "settings_changed",
    update: (shipping, openedVersion) =>
      updateShippingSettings({ version: openedVersion, shipping }),
  });
  const [methods, switches] = useWatch({ control: form.control, name: ["methods", "payments"] });
  const canDeliver = methods.some(
    ({ active, carrier }) => active && (brokerCarriers?.includes(carrier) ?? true),
  );
  const usable = usablePaymentMethods({ switches, operatorMethods, hasBankAccount });

  return (
    <EditForm
      save={save}
      title={content.title}
      main={
        <>
          {!canDeliver && <FormAlert tone="error">{content.closed.shipping}</FormAlert>}
          {usable.length === 0 && <FormAlert tone="error">{content.closed.payment}</FormAlert>}
          <ShippingMethodsSection form={form} />
          <SectionCard title={content.delivery.title}>
            <Input
              label={content.delivery.threshold}
              hint={content.delivery.thresholdHint}
              inputMode="decimal"
              autoComplete="off"
              {...fieldProps(form, "freeShippingThreshold")}
            />
            <Input
              label={content.delivery.dispatchTime}
              hint={content.delivery.dispatchTimeHint}
              autoComplete="off"
              {...fieldProps(form, "dispatchTime")}
            />
          </SectionCard>
        </>
      }
      side={
        <>
          <SectionCard title={content.payments.title} className="space-y-3">
            {checkoutPaymentMethods.map((method) => (
              <div key={method}>
                <SwitchField
                  form={form}
                  name={`payments.${method}`}
                  label={content.payments.names[method]}
                />
                {switches[method] && !usable.includes(method) && (
                  <p className="text-sm text-muted">
                    {method === PaymentMethod.BANK_TRANSFER
                      ? content.payments.noAccount
                      : content.payments.unsupported(content.payments.names[method])}
                  </p>
                )}
              </div>
            ))}
          </SectionCard>
          {children}
        </>
      }
    />
  );
}
