"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { accountContent } from "@/content/pl/account";
import { saveProfileAction } from "@/lib/account/actions";
import { profileInputSchema, type ProfileInput } from "@/lib/validation/account";

const { details: content, common, errors } = accountContent;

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
  const router = useRouter();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors: fieldErrors, isSubmitting },
  } = useForm<ProfileInput, unknown, ProfileOutput>({
    resolver: zodResolver(profileInputSchema),
    mode: "onTouched",
    defaultValues: { name, phone: phone ?? "" },
  });

  const onSubmit = handleSubmit(async (data) => {
    setStatus(null);
    try {
      const result = await saveProfileAction(data);
      if (!result.ok) {
        setStatus({ ok: false, text: errors[result.error] });
        return;
      }
      setStatus({ ok: true, text: common.saved });
      router.refresh();
    } catch {
      setStatus({ ok: false, text: errors.server_error });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Input
          label={content.name}
          autoComplete="name"
          error={fieldErrors.name?.message}
          {...register("name")}
        />
        <Input
          label={content.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          hint={content.phoneHint}
          error={fieldErrors.phone?.message}
          {...register("phone")}
        />
        <Input
          label={content.emailLabel}
          type="email"
          value={email}
          readOnly
          hint={content.emailHint}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? common.saving : common.save}
        </Button>
        {status && (
          <p
            role={status.ok ? "status" : "alert"}
            className={status.ok ? "text-success" : "text-danger"}
          >
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
