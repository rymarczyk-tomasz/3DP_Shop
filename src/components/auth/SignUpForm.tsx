"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthSubmitButton } from "@/components/auth/AuthSubmitButton";
import { authErrorMessage } from "@/components/auth/messages";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionHeading } from "@/components/ui/Heading";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { verifiedSignInPath } from "@/lib/auth/session-rules";
import { authClient } from "@/lib/auth/client";
import {
  isPasswordLengthValid,
  passwordMaxLength,
  passwordMinLength,
} from "@/lib/auth/password-rules";
import { isEmailAddress } from "@/lib/email-address";
import { formText } from "@/lib/form-text";
import type { AcceptedVersions } from "@/lib/legal/store";

const { signUp: content, validation } = authContent;

type FieldErrors = Partial<Record<"name" | "email" | "password" | "terms", string>>;

function validate(form: FormData): FieldErrors {
  const errors: FieldErrors = {};
  const name = formText(form, "name").trim();
  const email = formText(form, "email").trim();
  const password = formText(form, "password");
  if (name.length < 2) errors.name = validation.name;
  if (!isEmailAddress(email)) errors.email = validation.email;
  if (!isPasswordLengthValid(password)) {
    errors.password = validation.passwordLength;
  }
  if (form.get("terms") !== "on") errors.terms = validation.terms;
  return errors;
}

export function SignUpForm({ legalVersions }: { legalVersions: AcceptedVersions }) {
  const router = useRouter();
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
      name: formText(form, "name").trim(),
      email: formText(form, "email").trim(),
      password: formText(form, "password"),
      callbackURL: verifiedSignInPath,
      // Checked again on the server (src/lib/auth, hooks.before) and saved in Consent.
      acceptTerms: true,
      legalVersions,
    } as Parameters<typeof authClient.signUp.email>[0]);
    setPending(false);
    if (signUpError) {
      setError(authErrorMessage(signUpError));
      // The new versions come with an unticked box.
      if (signUpError.code === "TERMS_CHANGED") router.refresh();
      return;
    }
    // The same screen for a new and an existing e-mail (docs/SECURITY.md, section 2).
    setDone(true);
  }

  if (done) {
    return (
      <div role="status" className="space-y-3">
        <SectionHeading>{content.done.heading}</SectionHeading>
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
          key={`${legalVersions.terms}/${legalVersions.privacy}`}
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
      <AuthSubmitButton
        pending={pending}
        label={content.submit}
        pendingLabel={content.submitting}
      />
    </form>
  );
}
