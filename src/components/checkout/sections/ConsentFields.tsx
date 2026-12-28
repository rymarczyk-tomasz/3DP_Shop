import Link from "next/link";
import type { ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { FieldError } from "@/components/ui/Field";
import { checkoutContent } from "@/content/pl/checkout";
import { legalPages } from "@/content/pl/legal";
import { fieldErrorOf } from "@/lib/form-field";
import type { CheckoutForm } from "./form";

const { summary: content } = checkoutContent;
const errorId = "consent-error";

function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      className="font-semibold text-accent-text underline underline-offset-4"
    >
      {children}
    </Link>
  );
}

// One box accepts both the terms and the privacy policy; the newsletter is separate.
export function ConsentFields({ form }: { form: CheckoutForm }) {
  const { control, setValue, register, formState } = form;
  const { errors, isSubmitted } = formState;
  const consented = useWatch({ control, name: "consents.terms" });
  const error = fieldErrorOf(errors, "consents.terms") ?? fieldErrorOf(errors, "consents.privacy");

  function setConsent(checked: boolean) {
    setValue("consents.terms", checked, { shouldValidate: isSubmitted });
    setValue("consents.privacy", checked, { shouldValidate: isSubmitted });
  }

  return (
    <div className="space-y-1">
      <Checkbox
        compact
        checked={consented}
        onChange={(event) => setConsent(event.target.checked)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        label={
          <>
            {content.consentBefore}
            <LegalLink href={legalPages.terms.path}>{content.terms}</LegalLink>
            {content.consentMiddle}
            <LegalLink href={legalPages.privacy.path}>{content.privacy}</LegalLink>
          </>
        }
      />
      {error && <FieldError id={errorId}>{error}</FieldError>}
      <Checkbox compact label={content.newsletter} {...register("consents.newsletter")} />
    </div>
  );
}
