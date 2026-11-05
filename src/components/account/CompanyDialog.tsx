"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, type ReactElement } from "react";
import { get, useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { accountContent } from "@/content/pl/account";
import { saveCompanyAction } from "@/lib/account/actions";
import type { SavedCompany } from "@/lib/account/saved-data";
import { companyInputSchema, type CompanyData, type CompanyInput } from "@/lib/validation/account";

const { details: content, common, errors } = accountContent;

// Adds invoice data for one NIP, or edits it when `company` is given.
export function CompanyDialog({
  company,
  trigger,
}: {
  company?: SavedCompany;
  trigger: ReactElement;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors: fieldErrors, isSubmitting },
  } = useForm<CompanyInput, unknown, CompanyData>({
    resolver: zodResolver(companyInputSchema),
    mode: "onTouched",
    defaultValues: {
      nip: company?.nip ?? "",
      companyName: company?.companyName ?? "",
      address: {
        street: company?.street ?? "",
        postalCode: company?.postalCode ?? "",
        city: company?.city ?? "",
      },
      isDefault: company?.isDefault ?? false,
    },
  });
  const error = (path: string) =>
    (get(fieldErrors, path) as { message?: string } | undefined)?.message;

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      const result = await saveCompanyAction(company?.id ?? null, data);
      if (!result.ok) {
        setServerError(errors[result.error]);
        return;
      }
      setOpen(false);
      if (!company) reset();
      router.refresh();
    } catch {
      setServerError(errors.server_error);
    }
  });

  return (
    <Dialog
      title={company ? content.editCompany : content.addCompany}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setServerError(null);
      }}
      trigger={trigger}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Input
          label={content.nip}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0000000000"
          error={error("nip")}
          {...register("nip")}
        />
        <Input
          label={content.companyName}
          autoComplete="organization"
          error={error("companyName")}
          {...register("companyName")}
        />
        <Input
          label={content.street}
          autoComplete="billing street-address"
          error={error("address.street")}
          {...register("address.street")}
        />
        <div className="grid grid-cols-[1fr_1.5fr] gap-4">
          <Input
            label={content.postalCode}
            autoComplete="billing postal-code"
            placeholder="00-000"
            error={error("address.postalCode")}
            {...register("address.postalCode")}
          />
          <Input
            label={content.city}
            autoComplete="billing address-level2"
            error={error("address.city")}
            {...register("address.city")}
          />
        </div>
        {!company?.isDefault && <Checkbox label={content.isDefault} {...register("isDefault")} />}
        {serverError && (
          <p role="alert" className="rounded-option bg-danger-soft px-4 py-3 text-sm text-danger">
            {serverError}
          </p>
        )}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? common.saving : common.save}
        </Button>
      </form>
    </Dialog>
  );
}
