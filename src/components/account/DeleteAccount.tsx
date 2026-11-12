"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { accountContent, accountPaths } from "@/content/pl/account";
import {
  confirmAccountDeletionAction,
  requestAccountDeletionAction,
  type DeletionActionError,
} from "@/lib/account/delete-actions";

const { errors } = accountContent;
const { remove: text } = accountContent.settings;

function errorText(error: DeletionActionError): string {
  switch (error) {
    case "admin":
    case "active_orders":
    case "open_returns":
      return text.blockers[error];
    case "wrong_password":
      return text.wrongPassword;
    case "invalid_token":
      return text.invalidToken;
    case "unauthorized":
    case "rate_limited":
    case "server_error":
      return errors[error];
  }
}

// Step 1, in the settings: sends the confirmation link. Nothing is deleted here.
export function DeleteAccountRequestForm({ hasPassword }: { hasPassword: boolean }) {
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = hasPassword ? String(new FormData(form).get("currentPassword") ?? "") : null;
    setPending(true);
    setStatus(null);
    try {
      const result = await requestAccountDeletionAction(password);
      if (result.ok) {
        form.reset();
        setStatus({ ok: true, text: text.sent });
      } else {
        setStatus({ ok: false, text: errorText(result.error) });
      }
    } catch {
      setStatus({ ok: false, text: errors.server_error });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {hasPassword && (
        <div className="sm:max-w-sm">
          <Input
            label={text.password}
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="danger" disabled={pending}>
          {text.submit}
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

// Step 2, on the page behind the e-mail link: the button that really deletes the account.
export function DeleteAccountConfirmButton({ token }: { token: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      const result = await confirmAccountDeletionAction(token);
      if (result.ok) {
        // A full load: the header and the cart must forget the session.
        window.location.replace(accountPaths.deleted);
        return;
      }
      setError(errorText(result.error));
    } catch {
      setError(errors.server_error);
    }
    setPending(false);
  }

  return (
    <div className="space-y-3">
      <Button variant="danger" disabled={pending} onClick={confirm}>
        {pending ? text.confirming : text.confirmButton}
      </Button>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
