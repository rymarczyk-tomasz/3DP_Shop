import nodemailer, { type Transporter } from "nodemailer";
import { EmailConfigError, UndeliverableAddressError } from "@/lib/email/errors";
import { isAnonymizedEmail } from "@/lib/orders/anonymize";

export type MailAttachment = { filename: string; content: Buffer; contentType: string };

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: MailAttachment[];
};

let transporter: Transporter | null = null;

// SMTP from .env: Mailpit in development (docker compose), the real server in production. Tests
// use nodemailer's JSON transport, which builds the message and sends nothing.
function getTransporter(): Transporter {
  if (transporter) {
    return transporter;
  }
  if (process.env.NODE_ENV === "test") {
    transporter = nodemailer.createTransport({ jsonTransport: true });
    return transporter;
  }

  const port = Number(process.env.SMTP_PORT ?? 1025);
  const user = process.env.SMTP_USER;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "localhost",
    port,
    // Port 465 speaks TLS from the start; other ports upgrade with STARTTLS when offered.
    secure: port === 465,
    auth: user ? { user, pass: process.env.SMTP_PASSWORD ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  return transporter;
}

export const mailer = {
  async send(message: MailMessage): Promise<void> {
    const from = process.env.MAIL_FROM;
    if (!from) {
      throw new EmailConfigError("MAIL_FROM is not set");
    }
    // Orders of deleted accounts carry a placeholder address; nothing is ever sent there.
    if (isAnonymizedEmail(message.to)) {
      throw new UndeliverableAddressError();
    }
    await getTransporter().sendMail({ from, ...message });
  },

  // Connects and signs in without sending anything.
  async verify(): Promise<void> {
    await getTransporter().verify();
  },
};
