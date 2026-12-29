import { render } from "@react-email/render";
import { cloneElement, type ReactElement } from "react";
import { EmailLayout } from "@/lib/email/components";
import { mailer } from "@/lib/email/mailer";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";

type Component = (props: unknown) => ReactElement;

// Every template is a plain function that ends in <EmailLayout>, and the contact address goes
// into its footer. React has no context on the server, so the layout is reached by calling them.
function withContact(element: ReactElement, contactEmail: string | null): ReactElement {
  if (element.type === EmailLayout) {
    return cloneElement(element as ReactElement<{ contactEmail: string | null }>, { contactEmail });
  }
  return withContact((element.type as Component)(element.props), contactEmail);
}

export async function renderEmail(element: ReactElement): Promise<{ html: string; text: string }> {
  const { contact } = await fetchShopDetails();
  const email = withContact(element, contact.email);
  const [html, text] = await Promise.all([render(email), render(email, { plainText: true })]);
  return { html, text };
}

export async function sendEmail(
  to: string | readonly string[],
  subject: string,
  element: ReactElement,
): Promise<void> {
  const message = await renderEmail(element);
  await mailer.send({ to: [to].flat().join(", "), subject, ...message });
}
