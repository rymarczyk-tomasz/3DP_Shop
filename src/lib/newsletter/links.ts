import { openFromLink, purposeHmac, safeEqual, sealForLink } from "@/lib/crypto";
import { absoluteUrl } from "@/lib/seo/site";
import { newsletterPaths } from "@/content/pl/newsletter";

// The addresses in newsletter e-mails. The tokens are not stored and show no e-mail
// address. All a link can do is to put its own address on the list or take it off.

// Who a link is for. An account by its id, so the link works after a change of the e-mail address.
export type Subscriber = { kind: "account"; userId: string } | { kind: "guest"; emailHmac: string };

const signaturePattern = "[A-Za-z0-9_-]{43}";
const confirmationPattern = new RegExp(`^([A-Za-z0-9-]{1,64})\\.(${signaturePattern})$`);

const unsubscribePurpose = "newsletter-unsubscribe";
const signConfirmation = (id: string) => purposeHmac("newsletter-confirmation", id);

// Always the same for one subscriber and never expires: an old newsletter must keep a working link.
// Encrypted, so the ids that tie orders and consents together do not end up in browser histories
// and server logs.
export const unsubscribeToken = (subscriber: Subscriber) =>
  sealForLink(
    unsubscribePurpose,
    subscriber.kind === "account" ? `k.${subscriber.userId}` : `g.${subscriber.emailHmac}`,
  );

export function readUnsubscribeToken(token: string): Subscriber | null {
  const value = openFromLink(unsubscribePurpose, token);
  if (!value) return null;
  const id = value.slice(2);
  return value.startsWith("k.")
    ? { kind: "account", userId: id }
    : { kind: "guest", emailHmac: id };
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
