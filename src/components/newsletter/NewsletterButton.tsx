"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { ResultAlert } from "@/components/ui/ResultAlert";
import { newsletterContent as content } from "@/content/pl/newsletter";
import { confirmNewsletterAction, unsubscribeAction } from "@/lib/newsletter/actions";
import { useRequest } from "@/lib/use-request";

const actions = { confirm: confirmNewsletterAction, unsubscribe: unsubscribeAction };

type NewsletterButtonProps = { purpose: keyof typeof actions; token: string };

// The step that really changes something, on the page behind a link from an e-mail.
export function NewsletterButton({ purpose, token }: NewsletterButtonProps) {
  const text = content[purpose];
  const request = useRequest({ ...content.errors, invalid_token: text.invalid });

  if (request.done) {
    return (
      <>
        <ResultAlert tone="success">{text.done}</ResultAlert>
        <ButtonLink href="/" variant="secondary">
          {content.backToShop}
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      <p>{text.text}</p>
      {request.failure && <FormAlert tone="error">{request.failure}</FormAlert>}
      <Button
        disabled={request.pending}
        onClick={() => void request.run(() => actions[purpose](token))}
      >
        {request.pending ? text.pending : text.submit}
      </Button>
    </>
  );
}
