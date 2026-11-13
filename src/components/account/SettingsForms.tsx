"use client";

import { useState, type FormEvent } from "react";
import { authErrorMessage, type AuthClientError } from "@/components/auth/messages";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { accountContent, accountPaths } from "@/content/pl/account";
import { setNewsletterAction } from "@/lib/account/actions";
import { authClient } from "@/lib/auth/client";

const { settings: text, errors } = accountContent;

type Status = { ok: boolean; text: string } | null;

function StatusLine({ status }: { status: Status }) {
  if (!status) return null;
  return (
    <p role={status.ok ? "status" : "alert"} className={status.ok ? "text-success" : "text-danger"}>
      {status.text}
    </p>
  );
}

function errorText(error: AuthClientError, fallback?: string): string {
  if (error?.code === "EMAIL_CHANGE_NOT_ALLOWED") return text.email.admin;
  if (error?.code === "FAILED_TO_UNLINK_LAST_ACCOUNT") return text.google.lastMethod;
  return fallback ?? authErrorMessage(error);
}

// Better Auth checks the current password, the length and the leak list, and ends the other
// sessions (src/lib/auth/index.ts).
export function PasswordForm() {
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setStatus(null);
    const { error } = await authClient.changePassword({
      currentPassword: String(data.get("currentPassword") ?? ""),
      newPassword: String(data.get("newPassword") ?? ""),
    });
    setPending(false);
    if (error) {
      setStatus({ ok: false, text: errorText(error) });
      return;
    }
    form.reset();
    setStatus({ ok: true, text: text.password.done });
  }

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
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {text.password.submit}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function EmailChangeForm({ hasPassword }: { hasPassword: boolean }) {
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setStatus(null);
    // currentPassword is checked by the shop's hook before Better Auth sends anything.
    const { error } = await authClient.$fetch("/change-email", {
      method: "POST",
      body: {
        newEmail: String(data.get("newEmail") ?? "").trim(),
        currentPassword: hasPassword ? String(data.get("currentPassword") ?? "") : undefined,
        callbackURL: accountPaths.settings,
      },
    });
    setPending(false);
    if (error) {
      setStatus({ ok: false, text: errorText(error as AuthClientError) });
      return;
    }
    form.reset();
    setStatus({ ok: true, text: text.email.sent });
  }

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
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {text.email.submit}
        </Button>
        <StatusLine status={status} />
      </div>
    </form>
  );
}

export function NewsletterSwitch({ initial }: { initial: boolean }) {
  const [checked, setChecked] = useState(initial);
  const [status, setStatus] = useState<Status>(null);
  const [pending, setPending] = useState(false);

  async function change(next: boolean) {
    setPending(true);
    setStatus(null);
    try {
      const result = await setNewsletterAction(next);
      if (!result.ok) {
        setStatus({ ok: false, text: errors[result.error] });
        return;
      }
      setChecked(next);
      setStatus({ ok: true, text: next ? text.newsletter.on : text.newsletter.off });
    } catch {
      setStatus({ ok: false, text: errors.server_error });
    } finally {
      setPending(false);
    }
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
  const [status, setStatus] = useState<Status>(null);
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
