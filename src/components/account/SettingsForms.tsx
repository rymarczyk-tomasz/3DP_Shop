"use client";

import { useState } from "react";
import { authErrorMessage, type AuthClientError } from "@/components/auth/messages";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusLine, type FormStatus } from "@/components/ui/StatusLine";
import { Switch } from "@/components/ui/Switch";
import { accountContent, accountPaths } from "@/content/pl/account";
import { setNewsletterAction } from "@/lib/account/actions";
import { authClient } from "@/lib/auth/client";
import { formText } from "@/lib/form-text";
import { accountActionError } from "./action-error";
import { SubmitRow } from "./SubmitRow";
import { useStatusForm } from "./use-status-form";

const { settings: text } = accountContent;

function errorText(error: AuthClientError, fallback?: string): string {
  if (error?.code === "EMAIL_CHANGE_NOT_ALLOWED") return text.email.admin;
  if (error?.code === "FAILED_TO_UNLINK_LAST_ACCOUNT") return text.google.lastMethod;
  return fallback ?? authErrorMessage(error);
}

// Better Auth checks the current password, the length and the leak list, and ends the other
// sessions (src/lib/auth/index.ts).
export function PasswordForm() {
  const { status, pending, onSubmit } = useStatusForm(async (data) => {
    const { error } = await authClient.changePassword({
      currentPassword: formText(data, "currentPassword"),
      newPassword: formText(data, "newPassword"),
    });
    return error ? { ok: false, text: errorText(error) } : { ok: true, text: text.password.done };
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Input
          label={text.password.current}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
        <Input
          label={text.password.next}
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          hint={text.password.nextHint}
          required
        />
      </div>
      <SubmitRow label={text.password.submit} pending={pending} status={status} />
    </form>
  );
}

export function EmailChangeForm({ hasPassword }: { hasPassword: boolean }) {
  const { status, pending, onSubmit } = useStatusForm(async (data) => {
    // currentPassword is checked by the shop's hook before Better Auth sends anything.
    const { error } = await authClient.$fetch("/change-email", {
      method: "POST",
      body: {
        newEmail: formText(data, "newEmail").trim(),
        currentPassword: hasPassword ? formText(data, "currentPassword") : undefined,
        callbackURL: accountPaths.settings,
      },
    });
    return error
      ? { ok: false, text: errorText(error as AuthClientError) }
      : { ok: true, text: text.email.sent };
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Input
          label={text.email.next}
          name="newEmail"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          required
        />
        {hasPassword && (
          <Input
            label={text.email.password}
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        )}
      </div>
      <SubmitRow label={text.email.submit} pending={pending} status={status} />
    </form>
  );
}

export function NewsletterSwitch({ initial }: { initial: boolean }) {
  const [checked, setChecked] = useState(initial);
  const [status, setStatus] = useState<FormStatus | null>(null);
  const [pending, setPending] = useState(false);

  async function change(next: boolean) {
    setPending(true);
    setStatus(null);
    const error = await accountActionError(() => setNewsletterAction(next));
    if (error) {
      setStatus({ ok: false, text: error });
    } else {
      setChecked(next);
      setStatus({ ok: true, text: next ? text.newsletter.on : text.newsletter.off });
    }
    setPending(false);
  }

  return (
    <div className="space-y-2">
      <Switch
        label={text.newsletter.label}
        checked={checked}
        disabled={pending}
        onCheckedChange={change}
      />
      <StatusLine status={status} />
    </div>
  );
}

export function SignOutEverywhereButton() {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="danger"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.revokeSessions();
        window.location.replace("/logowanie");
      }}
    >
      {pending ? text.sessions.signingOut : text.sessions.signOutAll}
    </Button>
  );
}

// Better Auth refuses to unlink the only way to sign in.
export function UnlinkGoogleButton({ accountId }: { accountId: string }) {
  const [status, setStatus] = useState<FormStatus | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setStatus(null);
          const { error } = await authClient.unlinkAccount({ accountId });
          setPending(false);
          if (error) {
            setStatus({ ok: false, text: errorText(error) });
            return;
          }
          setStatus({ ok: true, text: text.google.unlinked });
          window.location.reload();
        }}
      >
        {text.google.unlink}
      </Button>
      <StatusLine status={status} />
    </div>
  );
}
