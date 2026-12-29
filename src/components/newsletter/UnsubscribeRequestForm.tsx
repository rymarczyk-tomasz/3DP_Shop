"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { ResultAlert } from "@/components/ui/ResultAlert";
import { newsletterContent } from "@/content/pl/newsletter";
import { fieldProps } from "@/lib/form-field";
import { requestUnsubscribeLinkAction } from "@/lib/newsletter/actions";
import { useRequest } from "@/lib/use-request";
import { unsubscribeRequestSchema, type UnsubscribeRequest } from "@/lib/validation/newsletter";

const { request: text, unsubscribe, errors } = newsletterContent;

// The e-mail of someone who has no newsletter with the link at hand.
export function UnsubscribeRequestForm() {
  const form = useForm<UnsubscribeRequest>({
    resolver: zodResolver(unsubscribeRequestSchema),
    defaultValues: { email: "" },
  });
  const request = useRequest({ ...errors, invalid_token: unsubscribe.invalid });

  if (request.done) return <ResultAlert tone="info">{text.sent}</ResultAlert>;
  return (
    // The method matters only before the page is hydrated: a GET would put the e-mail in the address.
    <form
      method="post"
      onSubmit={form.handleSubmit((data) => request.run(() => requestUnsubscribeLinkAction(data)))}
      noValidate
      className="max-w-md space-y-5"
    >
      <Input
        type="email"
        label={text.email}
        autoComplete="email"
        required
        {...fieldProps(form, "email")}
      />
      {request.failure && <FormAlert tone="error">{request.failure}</FormAlert>}
      <Button type="submit" disabled={request.pending}>
        {request.pending ? text.submitting : text.submit}
      </Button>
    </form>
  );
}
