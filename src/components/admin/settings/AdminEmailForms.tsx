"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionStatus } from "@/components/ui/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextLink } from "@/components/ui/TextLink";
import { adminPaths } from "@/content/pl/admin";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { confirmAdminEmail, requestAdminEmail } from "@/lib/admin/settings-actions";
import { fieldProps } from "@/lib/form-field";
import { adminEmailFormSchema } from "@/lib/validation/settings-form";
import { ConfirmationFields, emptyConfirmation } from "@/components/admin/form/ConfirmationFields";

const { adminEmail: content } = settingsFormContent;

type FormInput = z.input<typeof adminEmailFormSchema>;

const emptyForm: FormInput = { email: "", ...emptyConfirmation };

// Step 1: the password, the code and the new address. Nothing changes yet.
export function AdminEmailForm({ currentEmail }: { currentEmail: string }) {
  const { message, pending, run, messageRef } = useAdminAction(settingsActionErrors);
  const form = useForm<FormInput, unknown, z.output<typeof adminEmailFormSchema>>({
    resolver: zodResolver(adminEmailFormSchema),
    mode: "onTouched",
    defaultValues: emptyForm,
  });
  const submit = form.handleSubmit(() =>
    run(
      () => requestAdminEmail(form.getValues()),
      () => {
        form.reset(emptyForm);
        return content.sent;
      },
    ),
  );
  return (
    <SectionCard title={content.email}>
      <form onSubmit={(event) => void submit(event)} noValidate className="flex flex-col gap-4">
        <p className="wrap-anywhere">{content.current(currentEmail)}</p>
        <p className="text-sm text-muted">{content.intro}</p>
        <Input
          label={content.email}
          type="email"
          autoComplete="off"
          {...fieldProps(form, "email")}
        />
        <ConfirmationFields form={form} />
        <SubmitButton className="self-start" disabled={pending}>
          {content.submit}
        </SubmitButton>
        <ActionStatus message={message} messageRef={messageRef} />
      </form>
    </SectionCard>
  );
}

function watchHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const tokenInHash = () => new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";

// Step 2, behind the link: opening the page changes nothing, because inboxes preview links.
export function ConfirmAdminEmail() {
  const token = useSyncExternalStore(watchHash, tokenInHash, () => null);
  const [done, setDone] = useState(false);
  const { message, pending, run, messageRef } = useAdminAction(settingsActionErrors);
  return (
    <SectionCard title={content.confirmTitle}>
      {/* Signing in on the way drops the token from the address. */}
      {token === "" && <p>{content.openAgain}</p>}
      {token && !done && (
        <>
          <p>{content.confirmText}</p>
          <Button
            className="self-start"
            disabled={pending}
            onClick={() =>
              run(
                () => confirmAdminEmail({ token }),
                ({ notified }) => {
                  setDone(true);
                  return notified ? content.confirmed : content.confirmedNotNotified;
                },
              )
            }
          >
            {content.confirm}
          </Button>
        </>
      )}
      <ActionStatus message={message} messageRef={messageRef} />
      {message?.failed && <TextLink href={adminPaths.adminEmail}>{content.again}</TextLink>}
    </SectionCard>
  );
}
