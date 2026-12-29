import { expect } from "@playwright/test";

// Mailpit's HTTP API (docker compose service "mailpit"; a service in the CI e2e job).
const mailpitUrl = process.env.MAILPIT_URL ?? "http://localhost:8025";

type MailpitMessage = { ID: string; Subject: string; To: { Address: string }[] };

export async function findMessages(to: string): Promise<MailpitMessage[]> {
  const query = new URLSearchParams({ query: `to:"${to}"`, limit: "200" });
  const response = await fetch(`${mailpitUrl}/api/v1/search?${query}`);
  if (!response.ok) {
    throw new Error(
      `Mailpit answered ${response.status}. Is it running? docker compose up -d mailpit`,
    );
  }
  const body = (await response.json()) as { messages: MailpitMessage[] };
  return body.messages;
}

// Waits until a message with this subject reaches the recipient. E-mails leave after the
// response, so they can arrive a moment after the page shows the result.
export async function expectEmail(to: string, subject: string): Promise<MailpitMessage> {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        found = (await findMessages(to)).find((message) => message.Subject === subject);
        return Boolean(found);
      },
      { message: `e-mail "${subject}" to ${to}`, timeout: 15_000 },
    )
    .toBe(true);
  return found as MailpitMessage;
}

// Like expectEmail, for a subject that carries numbers.
export async function expectEmailMatching(to: string, subject: RegExp) {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        found = (await findMessages(to)).find((message) => subject.test(message.Subject));
        return Boolean(found);
      },
      { message: `e-mail ${subject} to ${to}`, timeout: 15_000 },
    )
    .toBe(true);
  return found as MailpitMessage;
}

// The first link in a message whose address contains the given part, e.g. "/verify-email".
export async function linkIn(message: MailpitMessage, part: string): Promise<string> {
  const response = await fetch(`${mailpitUrl}/api/v1/message/${message.ID}`);
  const body = (await response.json()) as { Text: string; HTML: string };
  const links = `${body.Text}\n${body.HTML}`.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
  const link = links.map((url) => url.replace(/&amp;/g, "&")).find((url) => url.includes(part));
  if (!link) throw new Error(`No link with ${part} in "${message.Subject}"`);
  return link;
}
