"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/auth/AuthShell";
import { authErrorMessage } from "@/components/auth/messages";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { passwordMaxLength, passwordMinLength } from "@/lib/auth/password-rules";
import { useHydrated } from "@/lib/use-hydrated";

const { reset, newPassword, validation } = authContent;

export function RequestResetForm() {
  const isHydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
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
        <Link
          href="/logowanie"
          className="inline-flex min-h-tap items-center text-accent-text underline"
        >
          {reset.back}
        </Link>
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
      <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
        {pending ? reset.submitting : reset.submit}
      </Button>
      <Link
        href="/logowanie"
        className="inline-flex min-h-tap items-center text-accent-text underline"
      >
        {reset.back}
      </Link>
    </form>
  );
}

export function NewPasswordForm({ token }: { token: string | null }) {
  const isHydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(!token);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < passwordMinLength || password.length > passwordMaxLength) {
      setError(validation.passwordLength);
      return;
    }
    if (password !== String(form.get("confirm") ?? "")) {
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
      <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
        {pending ? newPassword.submitting : newPassword.submit}
      </Button>
    </form>
  );
}
