import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { authEmailContent as content } from "@/content/pl/auth";
import { formatDateTimePL } from "@/lib/dates";
import { EmailButton, EmailLayout, Heading, Muted, Text } from "@/lib/email/components";
import { mailer } from "@/lib/email/mailer";
import { absoluteUrl } from "@/lib/seo/site";

// Account e-mails (stage 8a). They carry one-time links, so they go out at once instead of
// through the Notification table, and a failure is logged without the address or the link.

async function send(to: string, subject: string, element: ReactElement): Promise<void> {
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  try {
    await mailer.send({ to, subject, html, text });
  } catch (error) {
    console.error(
      `[auth-mail] "${subject}" not sent:`,
      error instanceof Error ? error.name : "unknown error",
    );
    throw error;
  }
}

function LinkEmail(props: {
  preview: string;
  heading: string;
  text: string;
  button: string;
  url: string;
  footer: string;
}) {
  return (
    <EmailLayout preview={props.preview}>
      <Heading>{props.heading}</Heading>
      <Text>{props.text}</Text>
      <EmailButton href={props.url}>{props.button}</EmailButton>
      <Muted>{props.footer}</Muted>
    </EmailLayout>
  );
}

export const authEmails = {
  verifyEmail(to: string, url: string) {
    const { verify } = content;
    return send(
      to,
      verify.subject,
      <LinkEmail
        preview={verify.text}
        heading={verify.heading}
        text={verify.text}
        button={verify.button}
        url={url}
        footer={verify.ignore}
      />,
    );
  },

  // Someone tried to register an address that already has an account. The sign-up form shows
  // the same answer as for a new address; only the owner of the inbox learns about it.
  existingAccount(to: string) {
    const { existing } = content;
    return send(
      to,
      existing.subject,
      <LinkEmail
        preview={existing.text}
        heading={existing.heading}
        text={existing.text}
        button={existing.button}
        url={absoluteUrl("/logowanie")}
        footer={existing.ignore}
      />,
    );
  },

  resetPassword(to: string, url: string) {
    const { reset } = content;
    return send(
      to,
      reset.subject,
      <LinkEmail
        preview={reset.text}
        heading={reset.heading}
        text={reset.text}
        button={reset.button}
        url={url}
        footer={reset.ignore}
      />,
    );
  },

  // Sent to the current address before anything changes.
  confirmEmailChange(to: string, newEmail: string, url: string) {
    const { changeEmail } = content;
    return send(
      to,
      changeEmail.subject,
      <LinkEmail
        preview={changeEmail.heading}
        heading={changeEmail.heading}
        text={changeEmail.text(newEmail)}
        button={changeEmail.button}
        url={url}
        footer={changeEmail.ignore}
      />,
    );
  },

  // Sent to the old address once the new one is confirmed.
  emailChanged(to: string, newEmail: string) {
    const { emailChanged } = content;
    return send(
      to,
      emailChanged.subject,
      <EmailLayout preview={emailChanged.heading}>
        <Heading>{emailChanged.heading}</Heading>
        <Text>{emailChanged.text(newEmail)}</Text>
        <Text>{emailChanged.google}</Text>
        <Text>{emailChanged.notYou}</Text>
      </EmailLayout>,
    );
  },

  deleteAccountLink(to: string, url: string) {
    const { deleteAccount } = content;
    return send(
      to,
      deleteAccount.subject,
      <LinkEmail
        preview={deleteAccount.heading}
        heading={deleteAccount.heading}
        text={deleteAccount.text}
        button={deleteAccount.button}
        url={url}
        footer={deleteAccount.ignore}
      />,
    );
  },

  accountDeleted(to: string) {
    const { accountDeleted } = content;
    return send(
      to,
      accountDeleted.subject,
      <EmailLayout preview={accountDeleted.heading}>
        <Heading>{accountDeleted.heading}</Heading>
        <Text>{accountDeleted.text}</Text>
        <Text>{accountDeleted.thanks}</Text>
      </EmailLayout>,
    );
  },

  newDevice(to: string, { at, device }: { at: Date; device: string | null }) {
    const { newDevice } = content;
    const text = newDevice.text(formatDateTimePL(at), device ?? newDevice.unknownDevice);
    return send(
      to,
      newDevice.subject,
      <EmailLayout preview={text}>
        <Heading>{newDevice.heading}</Heading>
        <Text>{text}</Text>
        <Text>{newDevice.ok}</Text>
        <Text>{newDevice.notYou}</Text>
        <EmailButton href={absoluteUrl("/reset-hasla")}>{newDevice.button}</EmailButton>
      </EmailLayout>,
    );
  },
};
