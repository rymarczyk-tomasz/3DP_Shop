import { createElement } from "react";
import { emailContent } from "@/content/pl/emails";
import { db } from "@/lib/db";
import { AdminNoticeEmail } from "@/lib/email/order-emails";
import { sendEmail } from "@/lib/email/render";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { notificationRecipients } from "@/lib/settings/shop-details-store";

const { inquiry: texts } = emailContent.admin;
const minute = 60 * 1000;

// Tells the owner about a new inquiry. Only its number: who asks and for what is in the panel.
export async function notifyAboutInquiry({
  id,
  number,
}: {
  id: string;
  number: number;
}): Promise<boolean> {
  try {
    const subject = texts.subject(number);
    const element = createElement(AdminNoticeEmail, { subject, body: texts.body(number) });
    await sendEmail(await notificationRecipients(), subject, element);
    // Many: the inquiry may be deleted by now.
    await db.customRequest.updateMany({ where: { id }, data: { noticeSentAt: new Date() } });
    return true;
  } catch (error) {
    console.error(`[inquiry] notice of ${number} not sent: ${describeDeliveryError(error)}`);
    return false;
  }
}

// Notices that did not go out, for a day. After that the inquiry waits in the panel anyway. Part of
// the retry-post-payment job.
export async function retryInquiryNotices(now: Date): Promise<{ inquiryNotices: number }> {
  const due = await db.customRequest.findMany({
    where: {
      noticeSentAt: null,
      createdAt: {
        gte: new Date(now.getTime() - 24 * 60 * minute),
        // Younger ones may be on their way.
        lte: new Date(now.getTime() - 5 * minute),
      },
    },
    orderBy: { number: "asc" },
    take: 50,
    select: { id: true, number: true },
  });
  let inquiryNotices = 0;
  for (const inquiry of due) {
    if (await notifyAboutInquiry(inquiry)) inquiryNotices += 1;
  }
  return { inquiryNotices };
}
