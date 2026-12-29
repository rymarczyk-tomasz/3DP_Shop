"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { AddressFields } from "@/components/ui/AddressFields";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { settingsActionErrors, settingsFormContent as content } from "@/content/pl/settings-form";
import { updateSettings } from "@/lib/admin/settings-actions";
import { fieldProps } from "@/lib/form-field";
import type { AdminSettingsForm } from "@/lib/types/admin-settings";
import {
  settingsFormSchema,
  type SettingsFormData,
  type SettingsFormInput,
} from "@/lib/validation/settings-form";
import { ProducerSection } from "./ProducerSection";

const { company, contact, shop, notifications } = content;

type SettingsFormProps = AdminSettingsForm & {
  // Next to the form: links to what is changed on pages of its own.
  children: ReactNode;
};

export function SettingsForm({ version, values, children }: SettingsFormProps) {
  const form = useForm<SettingsFormInput, unknown, SettingsFormData>({
    resolver: zodResolver(settingsFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const save = useSaveForm({
    form,
    version,
    errors: settingsActionErrors,
    staleRefusal: "settings_changed",
    update: (settings, openedVersion) => updateSettings({ version: openedVersion, settings }),
  });
  return (
    <EditForm
      save={save}
      title={content.title}
      main={
        <>
          <SectionCard title={company.title}>
            <p className="text-sm text-muted">{company.intro}</p>
            <Input
              label={company.name}
              autoComplete="organization"
              {...fieldProps(form, "company.name")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={company.nip}
                inputMode="numeric"
                autoComplete="off"
                {...fieldProps(form, "company.nip")}
              />
              <Input
                label={company.regon}
                inputMode="numeric"
                autoComplete="off"
                {...fieldProps(form, "company.regon")}
              />
            </div>
            <AddressFields
              purpose="billing"
              labels={company}
              fieldProps={(name) => fieldProps(form, `company.address.${name}`)}
            />
          </SectionCard>
          <SectionCard title={contact.title}>
            <p className="text-sm text-muted">{contact.intro}</p>
            <Input label={contact.email} type="email" {...fieldProps(form, "contactEmail")} />
            <Input label={contact.phone} type="tel" {...fieldProps(form, "contactPhone")} />
          </SectionCard>
          <ProducerSection form={form} />
          <SectionCard title={shop.title}>
            <Input
              label={shop.infoBarText}
              hint={shop.infoBarHint}
              autoComplete="off"
              {...fieldProps(form, "infoBarText")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={shop.score}
                inputMode="decimal"
                autoComplete="off"
                {...fieldProps(form, "allegro.score")}
              />
              <Input
                label={shop.count}
                inputMode="numeric"
                autoComplete="off"
                {...fieldProps(form, "allegro.count")}
              />
            </div>
            <p className="text-sm text-muted">{shop.ratingHint}</p>
          </SectionCard>
        </>
      }
      side={
        <>
          <SectionCard title={notifications.title}>
            <Textarea
              label={notifications.emails}
              hint={notifications.hint}
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              {...fieldProps(form, "notificationEmails")}
            />
            <div>
              <SwitchField form={form} name="newOrderEmails" label={notifications.newOrders} />
              <p className="text-sm text-muted">{notifications.newOrdersHint}</p>
            </div>
          </SectionCard>
          {children}
        </>
      }
    />
  );
}
