"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { accountContent } from "@/content/pl/account";
import {
  confirmAccountDeletionAndLeaveAction,
  requestAccountDeletionAction,
  type DeletionActionError,
} from "@/lib/account/delete-actions";
import { formText } from "@/lib/form-text";
import { SubmitRow } from "./SubmitRow";
import { useStatusForm } from "./use-status-form";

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
  const { status, pending, onSubmit } = useStatusForm(async (data) => {
    const result = await requestAccountDeletionAction(
      hasPassword ? formText(data, "currentPassword") : null,
    );
    return result.ok ? { ok: true, text: text.sent } : { ok: false, text: errorText(result.error) };
  });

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
      <SubmitRow label={text.submit} variant="danger" pending={pending} status={status} />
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
      // On success the action redirects to the "account deleted" page itself.
      const result = await confirmAccountDeletionAndLeaveAction(token);
      if (result && !result.ok) setError(errorText(result.error));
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
