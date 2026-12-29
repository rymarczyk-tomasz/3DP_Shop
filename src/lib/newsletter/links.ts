import { identityPurposeHmac, purposeHmac, safeEqual } from "@/lib/crypto";
import { absoluteUrl } from "@/lib/seo/site";
import { newsletterPaths } from "@/content/pl/newsletter";

// The addresses in newsletter e-mails. The tokens are signed, not stored, and hold no e-mail
// address. All a link can do is to put its own address on the list or take it off.

// Who a link is for. An account by its id, so the link works after a change of the e-mail address.
export type Subscriber = { kind: "account"; userId: string } | { kind: "guest"; emailHmac: string };

const kindMarks = { account: "k", guest: "g" } as const;
const signaturePattern = "[A-Za-z0-9_-]{43}";
const unsubscribePattern = new RegExp(
  `^(?:k\\.([A-Za-z0-9_-]{1,64})|g\\.([0-9a-f]{64}))\\.(${signaturePattern})$`,
);
const confirmationPattern = new RegExp(`^([A-Za-z0-9-]{1,64})\\.(${signaturePattern})$`);

const signUnsubscribe = (subject: string) => identityPurposeHmac("newsletter-unsubscribe", subject);
const signConfirmation = (id: string) => purposeHmac("newsletter-confirmation", id);

// Always the same for one subscriber and never expires: an old newsletter must keep a working link.
// That is why the key is the one that is never rotated.
export function unsubscribeToken(subscriber: Subscriber): string {
  const id = subscriber.kind === "account" ? subscriber.userId : subscriber.emailHmac;
  const subject = `${kindMarks[subscriber.kind]}.${id}`;
  return `${subject}.${signUnsubscribe(subject)}`;
}

export function readUnsubscribeToken(token: string): Subscriber | null {
  const match = unsubscribePattern.exec(token);
  if (!match) return null;
  const [, userId, emailHmac, signature = ""] = match;
  const subscriber: Subscriber = userId
    ? { kind: "account", userId }
    : { kind: "guest", emailHmac: emailHmac ?? "" };
  const subject = `${kindMarks[subscriber.kind]}.${userId ?? emailHmac}`;
  return safeEqual(signature, signUnsubscribe(subject)) ? subscriber : null;
}

// For the row of a guest who asked for the newsletter. The row says how long the link works.
export const confirmationToken = (id: string) => `${id}.${signConfirmation(id)}`;

export function readConfirmationToken(token: string): string | null {
  const match = confirmationPattern.exec(token);
  if (!match) return null;
  const [, id = "", signature = ""] = match;
  return safeEqual(signature, signConfirmation(id)) ? id : null;
}

export const unsubscribeUrl = (subscriber: Subscriber) =>
  absoluteUrl(`${newsletterPaths.unsubscribe}/${unsubscribeToken(subscriber)}`);

export const confirmationUrl = (id: string) =>
  absoluteUrl(`${newsletterPaths.confirm}/${confirmationToken(id)}`);
