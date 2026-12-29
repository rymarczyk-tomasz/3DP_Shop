"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { orderLinkContent } from "@/content/pl/order-link";
import { requestOrderLinkAction } from "@/lib/orders/actions";
import type { OrderLinkPurpose } from "@/lib/types/orders";
import {
  orderLinkSchema,
  type OrderLinkData,
  type OrderLinkInput,
} from "@/lib/validation/order-link";

const { form: text, errors } = orderLinkContent;

// Order number and e-mail of a guest who has no link to the order.
export function OrderLinkForm({ purpose }: { purpose: OrderLinkPurpose }) {
  const form = useForm<OrderLinkInput, unknown, OrderLinkData>({
    resolver: zodResolver(orderLinkSchema),
    defaultValues: { orderNumber: "", email: "", purpose },
  });
  const [failure, setFailure] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const { isSubmitting, errors: fieldErrors } = form.formState;

  const onSubmit = form.handleSubmit(async () => {
    setFailure(null);
    try {
      const result = await requestOrderLinkAction(form.getValues());
      if (result.ok) setSent(true);
      else setFailure(errors[result.error]);
    } catch {
      setFailure(errors.server_error);
    }
  });

  if (sent) {
    return (
      <FormAlert
        tone="info"
        tabIndex={-1}
        // The button that was pressed is gone.
        ref={(message) => message?.focus()}
        className="text-base"
      >
        {text.sent}
      </FormAlert>
    );
  }

  return (
    // The method matters only before the page is hydrated: a GET would put the e-mail in the address.
    <form
      method="post"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
      className="max-w-md space-y-5"
    >
      <Input
        label={text.orderNumber}
        hint={text.orderNumberHint}
        error={fieldErrors.orderNumber?.message}
        inputMode="numeric"
        autoComplete="off"
        required
        {...form.register("orderNumber")}
      />
      <Input
        type="email"
        label={text.email}
        error={fieldErrors.email?.message}
        autoComplete="email"
        required
        {...form.register("email")}
      />
      {failure && <FormAlert tone="error">{failure}</FormAlert>}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? text.submitting : text.submit}
      </Button>
    </form>
  );
}
