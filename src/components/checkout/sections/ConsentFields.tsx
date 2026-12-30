import Link from "next/link";
import type { ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { Checkbox } from "@/components/ui/Checkbox";
import { FieldError } from "@/components/ui/Field";
import { checkoutContent } from "@/content/pl/checkout";
import { legalPages } from "@/content/pl/legal";
import { newsletterContent } from "@/content/pl/newsletter";
import { reviewsContent } from "@/content/pl/reviews";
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
type ConsentFieldsProps = {
  form: CheckoutForm;
  // A guest confirms the address before the newsletter starts.
  isGuest: boolean;
  asksReviewConsent: boolean;
};

export function ConsentFields({ form, isGuest, asksReviewConsent }: ConsentFieldsProps) {
  const { control, setValue, register, formState } = form;
  const { errors, isSubmitted } = formState;
  const consented = useWatch({ control, name: "consents.terms" });
  const newsletter = useWatch({ control, name: "consents.newsletter" });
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
      {isGuest && newsletter && (
        <p role="status" className="pl-8 text-sm text-muted">
          {newsletterContent.guestHint}
        </p>
      )}
      {asksReviewConsent && (
        <Checkbox compact label={reviewsContent.consent} {...register("consents.reviewRequest")} />
      )}
    </div>
  );
}
