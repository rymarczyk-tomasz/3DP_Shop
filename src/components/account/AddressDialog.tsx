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
import { saveAddressAction } from "@/lib/account/actions";
import type { SavedAddress } from "@/lib/account/saved-data";
import { addressInputSchema, type AddressData, type AddressInput } from "@/lib/validation/account";

const { addresses: content, common, errors } = accountContent;

// Adds a delivery address, or edits one when `address` is given.
export function AddressDialog({
  address,
  trigger,
}: {
  address?: SavedAddress;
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
  } = useForm<AddressInput, unknown, AddressData>({
    resolver: zodResolver(addressInputSchema),
    mode: "onTouched",
    defaultValues: {
      label: address?.label ?? "",
      name: address?.name ?? "",
      phone: address?.phone ?? "",
      address: {
        street: address?.street ?? "",
        postalCode: address?.postalCode ?? "",
        city: address?.city ?? "",
      },
      isDefault: address?.isDefault ?? false,
    },
  });
  const error = (path: string) =>
    (get(fieldErrors, path) as { message?: string } | undefined)?.message;

  const onSubmit = handleSubmit(async (data) => {
    setServerError(null);
    try {
      const result = await saveAddressAction(address?.id ?? null, data);
      if (!result.ok) {
        setServerError(errors[result.error]);
        return;
      }
      setOpen(false);
      if (!address) reset();
      router.refresh();
    } catch {
      setServerError(errors.server_error);
    }
  });

  return (
    <Dialog
      title={address ? content.editAddress : content.addAddress}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setServerError(null);
      }}
      trigger={trigger}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Input
          label={content.fields.label}
          hint={content.fields.labelHint}
          autoComplete="off"
          error={error("label")}
          {...register("label")}
        />
        <Input
          label={content.fields.name}
          autoComplete="shipping name"
          error={error("name")}
          {...register("name")}
        />
        <Input
          label={content.fields.phone}
          type="tel"
          inputMode="tel"
          autoComplete="shipping tel-national"
          error={error("phone")}
          {...register("phone")}
        />
        <Input
          label={content.fields.street}
          autoComplete="shipping street-address"
          error={error("address.street")}
          {...register("address.street")}
        />
        <div className="grid grid-cols-[1fr_1.5fr] gap-4">
          <Input
            label={content.fields.postalCode}
            autoComplete="shipping postal-code"
            placeholder="00-000"
            error={error("address.postalCode")}
            {...register("address.postalCode")}
          />
          <Input
            label={content.fields.city}
            autoComplete="shipping address-level2"
            error={error("address.city")}
            {...register("address.city")}
          />
        </div>
        {!address?.isDefault && (
          <Checkbox label={content.fields.isDefault} {...register("isDefault")} />
        )}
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
