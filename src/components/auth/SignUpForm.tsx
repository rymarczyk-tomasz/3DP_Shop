"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { FormAlert } from "@/components/auth/AuthShell";
import { authErrorMessage } from "@/components/auth/messages";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { passwordMaxLength, passwordMinLength } from "@/lib/auth/password-rules";
import { useHydrated } from "@/lib/use-hydrated";

const { signUp: content, validation } = authContent;

type FieldErrors = Partial<Record<"name" | "email" | "password" | "terms", string>>;

function validate(form: FormData): FieldErrors {
  const errors: FieldErrors = {};
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (name.length < 2) errors.name = validation.name;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = validation.email;
  if (password.length < passwordMinLength || password.length > passwordMaxLength) {
    errors.password = validation.passwordLength;
  }
  if (form.get("terms") !== "on") errors.terms = validation.terms;
  return errors;
}

export function SignUpForm() {
  const isHydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const errors = validate(form);
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setPending(true);
    const { error: signUpError } = await authClient.signUp.email({
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
      callbackURL: "/logowanie?zweryfikowano=1",
      // Checked again on the server (src/lib/auth, hooks.before) and saved in Consent.
      acceptTerms: true,
    } as Parameters<typeof authClient.signUp.email>[0]);
    setPending(false);
    if (signUpError) {
      setError(authErrorMessage(signUpError));
      return;
    }
    // The same screen for a new and an existing e-mail (docs/SECURITY.md, section 2).
    setDone(true);
  }

  if (done) {
    return (
      <div role="status" className="space-y-3">
        <h2 className="font-display text-[28px] uppercase">{content.done.heading}</h2>
        <p>{content.done.text}</p>
      </div>
    );
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-4" noValidate>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <Input
        label={content.name}
        name="name"
        autoComplete="name"
        required
        error={fieldErrors.name}
      />
      <Input
        label={content.email}
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        error={fieldErrors.email}
      />
      <Input
        label={content.password}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={passwordMinLength}
        maxLength={passwordMaxLength}
        required
        hint={content.passwordHint}
        error={fieldErrors.password}
      />
      <div>
        <Checkbox
          label={content.terms}
          name="terms"
          aria-invalid={fieldErrors.terms ? true : undefined}
        />
        <p className="text-sm text-muted">
          <Link href="/regulamin" className="underline">
            {content.termsLink}
          </Link>
          {" · "}
          <Link href="/polityka-prywatnosci" className="underline">
            {content.privacyLink}
          </Link>
        </p>
        {fieldErrors.terms && (
          <p role="alert" className="text-sm text-danger">
            {fieldErrors.terms}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
        {pending ? content.submitting : content.submit}
      </Button>
    </form>
  );
}
