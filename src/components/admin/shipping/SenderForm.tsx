"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { AddressFields } from "@/components/ui/AddressFields";
import { Input } from "@/components/ui/Input";
import { RadioCard } from "@/components/ui/RadioCard";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminPaths } from "@/content/pl/admin";
import { shippingActionErrors, shippingFormContent } from "@/content/pl/shipping-form";
import { updateSender } from "@/lib/admin/shipping-actions";
import { fieldProps } from "@/lib/form-field";
import type { AdminSenderForm } from "@/lib/types/admin-shipping";
import {
  senderFormSchema,
  type SenderFormData,
  type SenderFormInput,
} from "@/lib/validation/shipping-form";

const { sender: content } = shippingFormContent;

export function SenderForm({ version, values }: AdminSenderForm) {
  const form = useForm<SenderFormInput, unknown, SenderFormData>({
    resolver: zodResolver(senderFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const save = useSaveForm({
    form,
    version,
    errors: shippingActionErrors,
    fieldOf: { point_not_found: "lockerDropOffPointId" },
    staleRefusal: "settings_changed",
    update: (sender, openedVersion) => updateSender({ version: openedVersion, sender }),
  });
  const lockerDispatch = useWatch({ control: form.control, name: "lockerDispatch" });

  return (
    <EditForm
      save={save}
      title={content.title}
      back={{ href: adminPaths.shipping, label: content.back }}
      main={
        <SectionCard title={content.addressTitle}>
          <Input label={content.company} {...fieldProps(form, "company")} />
          <Input label={content.name} hint={content.nameHint} {...fieldProps(form, "name")} />
          <AddressFields
            purpose="shipping"
            labels={content}
            fieldProps={(name) => fieldProps(form, `address.${name}`)}
          />
          <Input label={content.phone} type="tel" {...fieldProps(form, "phone")} />
          <Input label={content.email} type="email" {...fieldProps(form, "email")} />
        </SectionCard>
      }
      side={
        <SectionCard title={content.dispatchTitle}>
          <fieldset className="grid gap-3">
            <legend className="mb-1.5 text-sm font-semibold">{content.lockerDispatch}</legend>
            <RadioCard
              label={content.dropOff}
              value="drop_off"
              {...form.register("lockerDispatch")}
            />
            <RadioCard
              label={content.courierPickup}
              value="courier_pickup"
              {...form.register("lockerDispatch")}
            />
          </fieldset>
          {lockerDispatch === "drop_off" && (
            <Input
              label={content.point}
              hint={content.pointHint}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="uppercase"
              {...fieldProps(form, "lockerDropOffPointId")}
            />
          )}
          <p className="text-sm text-muted">{content.courierNote}</p>
          <fieldset className="grid gap-3">
            <legend className="mb-1.5 text-sm font-semibold">{content.label}</legend>
            <RadioCard label={content.a6} value="a6" {...form.register("labelPageFormat")} />
            <RadioCard label={content.a4} value="a4" {...form.register("labelPageFormat")} />
          </fieldset>
        </SectionCard>
      }
    />
  );
}
