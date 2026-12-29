import { createElement } from "react";
import { adminPaths } from "@/content/pl/admin";
import { alertsContent as content } from "@/content/pl/alerts";
import type { AlertKind } from "@/lib/alerts/kinds";
import { claimAlertEmail } from "@/lib/alerts/store";
import { AdminNoticeEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { absoluteUrl } from "@/lib/seo/site";
import { notificationRecipients } from "@/lib/settings/shop-details-store";

const { email: texts } = content;

const messageOf = (kind: AlertKind) =>
  kind === "email"
    ? texts.recovered
    : { subject: texts.subject(content.texts[kind].title), body: content.texts[kind].text };

// The e-mail about an open alert, at most one a day per kind. False when there is nothing to send
// or it did not go out; the next run tries again. No personal data: the details are in the panel.
export async function sendAlert(kind: AlertKind, now: Date): Promise<boolean> {
  const claim = await claimAlertEmail(kind, now);
  if (!claim) return false;
  try {
    const { subject, body } = messageOf(kind);
    const link = { url: absoluteUrl(adminPaths.dashboard), label: texts.link };
    const element = createElement(AdminNoticeEmail, { subject, body, link });
    await sendEmail(await notificationRecipients(), subject, element);
    return true;
  } catch (error) {
    await claim.release();
    console.error(`[alert] ${kind} not sent: ${describeDeliveryError(error)}`);
    return false;
  }
}
