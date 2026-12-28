"use client";

import { useState, type FormEvent } from "react";
import { AuthSubmitButton } from "@/components/auth/AuthSubmitButton";
import { authErrorMessage } from "@/components/auth/messages";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { formText } from "@/lib/form-text";

const { twoFactor: content, validation } = authContent;

// The second step of an admin sign-in: a code from the app or a one-time backup code.
export function TwoFactorForm({ next }: { next: string }) {
  const [useBackup, setUseBackup] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = formText(new FormData(event.currentTarget), "code").trim();
    if (!useBackup && !/^\d{6}$/.test(code)) {
      setError(validation.code);
      return;
    }
    if (useBackup && code.length < 6) {
      setError(validation.backupCode);
      return;
    }
    setError(null);
    setPending(true);
    const { error: verifyError } = useBackup
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (verifyError) {
      setPending(false);
      setError(authErrorMessage(verifyError));
      return;
    }
    window.location.replace(next);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4" noValidate>
      <p>{content.text}</p>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <Input
        key={useBackup ? "backup" : "totp"}
        label={useBackup ? content.backupCode : content.code}
        name="code"
        autoComplete="one-time-code"
        inputMode={useBackup ? "text" : "numeric"}
        maxLength={useBackup ? 32 : 6}
        required
      />
      <AuthSubmitButton
        pending={pending}
        label={content.submit}
        pendingLabel={content.submitting}
      />
      <Button variant="ghost" className="w-full" onClick={() => setUseBackup((value) => !value)}>
        {useBackup ? content.useTotp : content.useBackup}
      </Button>
    </form>
  );
}
