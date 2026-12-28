"use client";

import { useState, type FormEvent } from "react";
import { AuthSubmitButton } from "@/components/auth/AuthSubmitButton";
import { authErrorMessage } from "@/components/auth/messages";
import { ButtonLink } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { TextLink } from "@/components/ui/TextLink";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import {
  isPasswordLengthValid,
  passwordMaxLength,
  passwordMinLength,
} from "@/lib/auth/password-rules";
import { isEmailAddress } from "@/lib/email-address";
import { formText } from "@/lib/form-text";

const { reset, newPassword, validation } = authContent;

export function RequestResetForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = formText(new FormData(event.currentTarget), "email").trim();
    if (!isEmailAddress(email)) {
      setError(validation.email);
      return;
    }
    setError(null);
    setPending(true);
    const { error: requestError } = await authClient.requestPasswordReset({
      email,
      redirectTo: "/nowe-haslo",
    });
    setPending(false);
    // Only the limit is worth telling; the answer never says whether the account exists.
    if (requestError?.status === 429) {
      setError(authErrorMessage(requestError));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="space-y-4">
        <FormAlert tone="info">{reset.sent}</FormAlert>
        <TextLink href="/logowanie">{reset.back}</TextLink>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4" noValidate>
      <p>{reset.text}</p>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <Input
        label={reset.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
      />
      <AuthSubmitButton pending={pending} label={reset.submit} pendingLabel={reset.submitting} />
      <TextLink href="/logowanie">{reset.back}</TextLink>
    </form>
  );
}

export function NewPasswordForm({ token }: { token: string | null }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(!token);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = formText(form, "password");
    if (!isPasswordLengthValid(password)) {
      setError(validation.passwordLength);
      return;
    }
    if (password !== formText(form, "confirm")) {
      setError(newPassword.mismatch);
      return;
    }
    setError(null);
    setPending(true);
    const { error: resetError } = await authClient.resetPassword({
      newPassword: password,
      token: token ?? "",
    });
    setPending(false);
    if (resetError) {
      if (resetError.code === "INVALID_TOKEN") setInvalidLink(true);
      setError(authErrorMessage(resetError));
      return;
    }
    // Every session is signed out (revokeSessionsOnPasswordReset); the new one starts here.
    window.location.replace("/logowanie?haslo=zmienione");
  }

  if (invalidLink) {
    return (
      <div className="space-y-4">
        <FormAlert tone="error">{newPassword.invalidLink}</FormAlert>
        <ButtonLink href="/reset-hasla">{newPassword.requestNew}</ButtonLink>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4" noValidate>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <Input
        label={newPassword.password}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={passwordMinLength}
        maxLength={passwordMaxLength}
        hint={authContent.signUp.passwordHint}
        required
      />
      <Input
        label={newPassword.confirm}
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
      />
      <AuthSubmitButton
        pending={pending}
        label={newPassword.submit}
        pendingLabel={newPassword.submitting}
      />
    </form>
  );
}
