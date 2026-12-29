import { emailContent } from "@/content/pl/emails";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import { CustomerMessageEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { notificationRecipients } from "@/lib/settings/shop-details-store";

export type CustomerMessageResult = "sent" | "sent_without_copy" | "failed";

// "Napisz do klienta". The text is never stored or logged; the owner's record is the copy sent to
// the notification addresses. Two messages instead of a hidden copy, so a refused customer address is
// seen as a failure even when the copy goes through.
export async function sendCustomerMessage(
  orderId: string,
  message: string,
): Promise<CustomerMessageResult> {
  const logFailure = (what: string, error: unknown) =>
    console.error(`[notify] ${what} failed for order ${orderId}: ${describeDeliveryError(error)}`);

  let copyTo: string[];
  let number: number;
  try {
    // Checked before anything is sent: a message without a copy should be the exception.
    copyTo = await notificationRecipients();
    const { order, email } = await loadOrderEmailContext(orderId);
    number = order.number;
    await sendEmail(
      email,
      emailContent.message.subject(number),
      <CustomerMessageEmail number={number} message={message} orderUrl={order.orderUrl} />,
    );
  } catch (error) {
    logFailure("customer message", error);
    return "failed";
  }

  try {
    await sendEmail(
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
