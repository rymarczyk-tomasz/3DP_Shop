import type { ReactElement } from "react";
import { emailContent } from "@/content/pl/emails";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import { CustomerMessageEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { notificationRecipients } from "@/lib/settings/shop-details-store";

export type CustomerMessageResult = "sent" | "sent_without_copy" | "failed";

type Letter = {
  to: string;
  subject: string;
  body: ReactElement;
  copy: { subject: string; body: ReactElement };
};

// A message the admin wrote. The text is never stored or logged; the owner's record is the copy sent
// to the notification addresses. Two messages instead of a hidden copy, so a refused customer
// address is seen as a failure even when the copy goes through. `about` is for the log.
async function sendWithCopy(
  about: string,
  prepare: () => Promise<Letter>,
): Promise<CustomerMessageResult> {
  const logFailure = (what: string, error: unknown) =>
    console.error(`[notify] ${what} failed for ${about}: ${describeDeliveryError(error)}`);

  let copyTo: string[];
  let letter: Letter;
  try {
    // Checked before anything is sent: a message without a copy should be the exception.
    copyTo = await notificationRecipients();
    letter = await prepare();
    await sendEmail(letter.to, letter.subject, letter.body);
  } catch (error) {
    logFailure("customer message", error);
    return "failed";
  }

  try {
    await sendEmail(copyTo, letter.copy.subject, letter.copy.body);
    return "sent";
  } catch (error) {
    logFailure("copy of the customer message", error);
    return "sent_without_copy";
  }
}

// "Napisz do klienta" at an order.
export function sendCustomerMessage(
  orderId: string,
  message: string,
): Promise<CustomerMessageResult> {
  return sendWithCopy(`order ${orderId}`, async () => {
    const { order, email } = await loadOrderEmailContext(orderId);
    const { subject, heading, copySubject } = emailContent.message;
    const text = { heading: heading(order.number), message };
    return {
      to: email,
      subject: subject(order.number),
      body: <CustomerMessageEmail {...text} orderUrl={order.orderUrl} />,
      copy: { subject: copySubject(order.number), body: <CustomerMessageEmail {...text} /> },
    };
  });
}

// The answer to a question about a custom order.
export function sendInquiryReply(
  { id, number, email }: { id: string; number: number; email: string },
  message: string,
): Promise<CustomerMessageResult> {
  return sendWithCopy(`inquiry ${id}`, async () => {
    const { subject, heading, copySubject } = emailContent.inquiryReply;
    const body = <CustomerMessageEmail heading={heading(number)} message={message} />;
    return {
      to: email,
      subject: subject(number),
      body,
      copy: { subject: copySubject(number), body },
    };
  });
}
