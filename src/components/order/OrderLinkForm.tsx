"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { ResultAlert } from "@/components/ui/ResultAlert";
import { orderLinkContent } from "@/content/pl/order-link";
import { fieldProps } from "@/lib/form-field";
import { requestOrderLinkAction } from "@/lib/orders/actions";
import type { OrderLinkPurpose } from "@/lib/types/orders";
import { useRequest } from "@/lib/use-request";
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
  const request = useRequest(errors);

  if (request.done) return <ResultAlert tone="info">{text.sent}</ResultAlert>;
  return (
    // The method matters only before the page is hydrated: a GET would put the e-mail in the address.
    <form
      method="post"
      onSubmit={form.handleSubmit(() =>
        request.run(() => requestOrderLinkAction(form.getValues())),
      )}
      noValidate
      className="max-w-md space-y-5"
    >
      <Input
        label={text.orderNumber}
        hint={text.orderNumberHint}
        inputMode="numeric"
        autoComplete="off"
        required
        {...fieldProps(form, "orderNumber")}
      />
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
