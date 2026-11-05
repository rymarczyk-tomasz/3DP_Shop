"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { authErrorMessage } from "@/components/auth/messages";
import { FormAlert } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { useHydrated } from "@/lib/use-hydrated";

const { signIn: content } = authContent;

export function SignInForm({ next }: { next: string }) {
  // Until hydration the button stays off, so the browser never submits the password natively.
  const isHydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    setError(null);
    setResent(false);
    setUnverifiedEmail(null);
    setPending(true);
    const { data, error: signInError } = await authClient.signIn.email({
      email,
      password,
      rememberMe: form.get("remember") === "on",
    });
    if (signInError) {
      setPending(false);
      if (signInError.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(email);
      setError(authErrorMessage(signInError));
      return;
    }
    // With 2FA on, the client plugin has already moved to the code page.
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return;
    window.location.replace(next);
  }

  async function resend() {
    if (!unverifiedEmail) return;
    // Always the same message, also when the limit stops the request.
    await authClient.sendVerificationEmail({
      email: unverifiedEmail,
      callbackURL: "/logowanie?zweryfikowano=1",
    });
    setResent(true);
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4" noValidate>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      {unverifiedEmail && (
        <div className="space-y-2">
          {resent ? (
            <FormAlert tone="info">{content.resent}</FormAlert>
          ) : (
            <Button variant="secondary" size="sm" onClick={resend}>
              {content.resend}
            </Button>
          )}
        </div>
      )}
      <Input
        label={content.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        placeholder="jan@kowalski.pl"
      />
      <Input
        label={content.password}
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Checkbox label={content.remember} name="remember" defaultChecked />
        <Link
          href="/reset-hasla"
          className="inline-flex min-h-tap items-center text-accent-text underline"
        >
          {content.forgot}
        </Link>
      </div>
      <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
        {pending ? content.submitting : content.submit}
      </Button>
    </form>
  );
}
