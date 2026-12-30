"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { CopyButton } from "@/components/order/CopyButton";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminPaths } from "@/content/pl/admin";
import { maintenanceFormContent as content } from "@/content/pl/maintenance-form";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { updateMaintenance } from "@/lib/admin/settings-actions";
import { fieldProps } from "@/lib/form-field";
import type { AdminMaintenanceForm } from "@/lib/types/admin-settings";
import {
  maintenanceFormSchema,
  type MaintenanceFormData,
  type MaintenanceFormInput,
} from "@/lib/validation/maintenance-form";

const { shop, preview } = content;

export function MaintenanceForm({
  version,
  values,
  previewUrl,
  closedByServer,
}: AdminMaintenanceForm) {
  const form = useForm<MaintenanceFormInput, unknown, MaintenanceFormData>({
    resolver: zodResolver(maintenanceFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const save = useSaveForm({
    form,
    version,
    errors: settingsActionErrors,
    staleRefusal: "settings_changed",
    update: (maintenance, openedVersion) =>
      updateMaintenance({ version: openedVersion, maintenance }),
  });
  return (
    <EditForm
      save={save}
      title={content.title}
      back={{ href: adminPaths.settings, label: settingsFormContent.back }}
      shopPath="/"
      main={
        <>
          {closedByServer && <FormAlert tone="info">{content.closedByServer}</FormAlert>}
          <SectionCard title={shop.title}>
            <p className="text-sm text-muted">{shop.intro}</p>
            <p className="text-sm text-muted">{shop.orders}</p>
            <SwitchField form={form} name="active" label={shop.active} />
            <Textarea
              label={shop.message}
              hint={shop.messageHint}
              {...fieldProps(form, "message")}
            />
            <p className="text-sm text-muted">{shop.google}</p>
          </SectionCard>
        </>
      }
      side={
        <SectionCard title={preview.title}>
          <p className="text-sm text-muted">{previewUrl ? preview.text : preview.none}</p>
          {previewUrl && (
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <Input label={preview.label} value={previewUrl} readOnly />
              </div>
              <CopyButton value={previewUrl} label={preview.copy} copiedLabel={preview.copied} />
            </div>
          )}
        </SectionCard>
      }
    />
  );
}
