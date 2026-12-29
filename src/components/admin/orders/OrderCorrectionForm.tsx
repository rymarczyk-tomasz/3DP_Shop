"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { PickupPointPicker } from "@/components/checkout/PickupPointPicker";
import { AddressFields } from "@/components/ui/AddressFields";
import { CompanyFields } from "@/components/ui/CompanyFields";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminOrdersContent, orderActionErrors } from "@/content/pl/admin-orders";
import { ShippingCarrier } from "@/generated/prisma/enums";
import type { OrderCorrectionForm as OrderCorrectionFormProps } from "@/lib/admin/order-correction";
import { correctCustomerData } from "@/lib/admin/order-change-actions";
import { orderHref } from "@/lib/admin/order-paths";
import { fieldErrorOf, fieldProps } from "@/lib/form-field";
import {
  orderCorrectionFormSchema,
  type OrderCorrectionData,
  type OrderCorrectionInput,
} from "@/lib/validation/order-correction";

const { correction: content } = adminOrdersContent;

export function OrderCorrectionForm({
  orderId,
  number,
  shippingName,
  version,
  values,
  point: savedPoint,
  invoiceLocked,
}: OrderCorrectionFormProps) {
  const form = useForm<OrderCorrectionInput, unknown, OrderCorrectionData>({
    resolver: zodResolver(orderCorrectionFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const [point, setPoint] = useState(savedPoint);
  const save = useSaveForm({
    form,
    version,
    errors: orderActionErrors,
    fieldOf: { pickup_point_not_found: "pickupPointId" },
    staleRefusal: "order_changed",
    update: (input, openedVersion) =>
      correctCustomerData({ orderId, version: openedVersion, values: input }),
  });
  return (
    <EditForm
      save={save}
      title={content.title(number)}
      back={{ href: orderHref(number), label: content.back(number) }}
      main={
        <>
          <SectionCard title={content.customer}>
            <Input label={content.name} autoComplete="off" {...fieldProps(form, "contact.name")} />
            <Input
              label={content.email}
              hint={content.emailHint}
              type="email"
              autoComplete="off"
              {...fieldProps(form, "contact.email")}
            />
            <Input
              label={content.phone}
              type="tel"
              autoComplete="off"
              {...fieldProps(form, "contact.phone")}
            />
          </SectionCard>
          <SectionCard title={content.delivery}>
            <p className="text-sm text-muted">{content.method(shippingName)}</p>
            {values.address ? (
              <AddressFields
                purpose="shipping"
                labels={content}
                fieldProps={(name) => fieldProps(form, `address.${name}`)}
              />
            ) : (
              <PickupPointPicker
                carrier={ShippingCarrier.INPOST_LOCKER}
                selected={point}
                onSelect={(chosen) => {
                  setPoint(chosen);
                  form.setValue("pickupPointId", chosen.id, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                }}
                error={fieldErrorOf(form.formState.errors, "pickupPointId")}
                // The broker's map belongs to the checkout; the list finds every point too.
                map={null}
              />
            )}
          </SectionCard>
          {(values.invoice || invoiceLocked) && (
            <SectionCard title={content.invoice}>
              {values.invoice ? (
                <CompanyFields
                  labels={content}
                  nip={fieldProps(form, "invoice.nip")}
                  companyName={fieldProps(form, "invoice.companyName")}
                  addressField={(name) => fieldProps(form, `invoice.address.${name}`)}
                  read={(name) => form.getValues(`invoice.${name}`)}
                  fill={(name, value) =>
                    form.setValue(`invoice.${name}`, value, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                />
              ) : (
                <p className="text-muted">{content.invoiceLocked}</p>
              )}
            </SectionCard>
          )}
        </>
      }
      side={<p className="px-1 text-sm text-muted">{content.note}</p>}
    />
  );
}
