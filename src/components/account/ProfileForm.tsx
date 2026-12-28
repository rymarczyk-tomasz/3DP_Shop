"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Input } from "@/components/ui/Input";
import type { FormStatus } from "@/components/ui/StatusLine";
import { accountContent } from "@/content/pl/account";
import { saveProfileAction } from "@/lib/account/actions";
import { fieldProps } from "@/lib/form-field";
import { profileInputSchema, type ProfileInput } from "@/lib/validation/account";
import { accountActionError } from "./action-error";
import { SubmitRow } from "./SubmitRow";

const { details: content, common } = accountContent;

type ProfileOutput = { name: string; phone: string | null };

export function ProfileForm({
  name,
  phone,
  email,
}: {
  name: string;
  phone: string | null;
  email: string;
}) {
  const [status, setStatus] = useState<FormStatus | null>(null);
  const form = useForm<ProfileInput, unknown, ProfileOutput>({
    resolver: zodResolver(profileInputSchema),
    mode: "onTouched",
    defaultValues: { name, phone: phone ?? "" },
  });

  const { isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (data) => {
    setStatus(null);
    const error = await accountActionError(() => saveProfileAction(data));
    // The form already shows the saved values; nothing else on the page uses them.
    setStatus(error ? { ok: false, text: error } : { ok: true, text: common.saved });
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Input label={content.name} autoComplete="name" {...fieldProps(form, "name")} />
        <Input
          label={content.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          hint={content.phoneHint}
          {...fieldProps(form, "phone")}
        />
        <Input
          label={content.emailLabel}
          type="email"
          value={email}
          readOnly
          hint={content.emailHint}
        />
      </div>
      <SubmitRow
        label={isSubmitting ? common.saving : common.save}
        pending={isSubmitting}
        status={status}
      />
    </form>
  );
}
