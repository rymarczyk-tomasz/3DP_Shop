import type { ReactElement } from "react";
import { authEmailContent as content } from "@/content/pl/auth";
import { formatDateTimePL } from "@/lib/dates";
import { EmailButton, EmailLayout, Heading, Muted, Text } from "@/lib/email/components";
import { sendEmail } from "@/lib/email/render";
import { absoluteUrl } from "@/lib/seo/site";

// Account e-mails (stage 8a). They carry one-time links, so they go out at once instead of
// through the Notification table, and a failure is logged without the address or the link.

async function send(
  to: string | readonly string[],
  subject: string,
  element: ReactElement,
): Promise<void> {
  try {
    await sendEmail(to, subject, element);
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

function DeletedEmail({ text }: { text: { heading: string; text: string; thanks: string } }) {
  return (
    <EmailLayout preview={text.heading}>
      <Heading>{text.heading}</Heading>
      <Text>{text.text}</Text>
      <Text>{text.thanks}</Text>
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

  // The admin's own address (src/lib/auth/admin-email-change.ts): the link goes to the new one, and
  // the old one learns about it at once.
  confirmAdminEmail(to: string, url: string) {
    const { adminEmail } = content;
    return send(
      to,
      adminEmail.confirm.subject,
      <LinkEmail
        preview={adminEmail.confirm.heading}
        heading={adminEmail.confirm.heading}
        text={adminEmail.confirm.text}
        button={adminEmail.confirm.button}
        url={url}
        footer={adminEmail.confirm.ignore}
      />,
    );
  },

  adminEmailRequested(to: string, newEmail: string) {
    const { requested, notYou } = content.adminEmail;
    return send(
      to,
      requested.subject,
      <EmailLayout preview={requested.heading}>
        <Heading>{requested.heading}</Heading>
        <Text>{requested.text(newEmail)}</Text>
        <Text>{notYou}</Text>
      </EmailLayout>,
    );
  },

  // To both addresses, one at a time.
  adminEmailChanged(to: string, newEmail: string) {
    const { changed, notYou } = content.adminEmail;
    return send(
      to,
      changed.subject,
      <EmailLayout preview={changed.heading}>
        <Heading>{changed.heading}</Heading>
        <Text>{changed.text(newEmail)}</Text>
        <Text>{notYou}</Text>
      </EmailLayout>,
    );
  },

  recipientsChanged(to: string) {
    const { recipients } = content;
    return send(
      to,
      recipients.subject,
      <EmailLayout preview={recipients.heading}>
        <Heading>{recipients.heading}</Heading>
        <Text>{recipients.text}</Text>
        <Text>{recipients.notYou}</Text>
      </EmailLayout>,
    );
  },

  // `account` is the end of the new number, or null when there is none any more.
  bankAccountChanged(to: string, account: string | null) {
    const { bankAccount } = content;
    return send(
      to,
      bankAccount.subject,
      <EmailLayout preview={bankAccount.heading}>
        <Heading>{bankAccount.heading}</Heading>
        <Text>{account ? bankAccount.changed(account) : bankAccount.removed}</Text>
        <Text>{bankAccount.notYou}</Text>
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
    return send(to, content.accountDeleted.subject, <DeletedEmail text={content.accountDeleted} />);
  },

  // The same for a customer who never had an account (/admin/klienci).
  customerDataDeleted(to: string) {
    const { customerDataDeleted: text } = content;
    return send(to, text.subject, <DeletedEmail text={text} />);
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
