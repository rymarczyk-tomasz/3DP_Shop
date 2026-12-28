import { render } from "@react-email/render";
import { emailContent } from "@/content/pl/emails";
import { mailer } from "@/lib/email/mailer";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import { CustomerMessageEmail } from "@/lib/email/order-emails";
import { adminRecipient, describeDeliveryError } from "@/lib/notifications/orders";

export type CustomerMessageResult = "sent" | "sent_without_copy" | "failed";

async function sendOne(to: string, subject: string, element: Parameters<typeof render>[0]) {
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  await mailer.send({ to, subject, html, text });
}

// "Napisz do klienta". The text is never stored or logged; the owner's record is the copy sent to
// ADMIN_NOTIFY_EMAIL. Two messages instead of a hidden copy, so a refused customer address is
// seen as a failure even when the copy goes through.
export async function sendCustomerMessage(
  orderId: string,
  message: string,
): Promise<CustomerMessageResult> {
  const logFailure = (what: string, error: unknown) =>
    console.error(`[notify] ${what} failed for order ${orderId}: ${describeDeliveryError(error)}`);

  let copyTo: string;
  let number: number;
  try {
    // Checked before anything is sent: a message without a copy should be the exception.
    copyTo = adminRecipient();
    const { order, email } = await loadOrderEmailContext(orderId);
    number = order.number;
    await sendOne(
      email,
      emailContent.message.subject(number),
      <CustomerMessageEmail number={number} message={message} orderUrl={order.orderUrl} />,
    );
  } catch (error) {
    logFailure("customer message", error);
    return "failed";
  }

  try {
    await sendOne(
      copyTo,
      emailContent.message.copySubject(number),
      <CustomerMessageEmail number={number} message={message} orderUrl={null} />,
    );
    return "sent";
  } catch (error) {
    logFailure("copy of the customer message", error);
    return "sent_without_copy";
  }
}
