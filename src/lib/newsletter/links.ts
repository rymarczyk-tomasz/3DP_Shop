import { openFromLink, purposeHmac, safeEqual, sealForLink } from "@/lib/crypto";
import { absoluteUrl } from "@/lib/seo/site";
import { newsletterPaths } from "@/content/pl/newsletter";

// The addresses in newsletter e-mails. The tokens are not stored and show no e-mail
// address. All a link can do is to put its own address on the list or take it off.

// Who a link is for. An account by its id, so the link works after a change of the e-mail address.
export type Subscriber = { kind: "account"; userId: string } | { kind: "guest"; emailHmac: string };

const signaturePattern = "[A-Za-z0-9_-]{43}";
const confirmationPattern = new RegExp(
  `^([A-Za-z0-9-]{1,64})\\.([0-9]{1,15})\\.(${signaturePattern})$`,
);

const unsubscribePurpose = "newsletter-unsubscribe";
const signConfirmation = (subject: string) => purposeHmac("newsletter-confirmation", subject);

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

// The row of a guest who asked for the newsletter, and when. The time is a part of the link, so a
// later request sends a link of its own and never makes an older one last longer.
export type ConfirmationRequest = { id: string; requestedAt: Date };

export function confirmationToken({ id, requestedAt }: ConfirmationRequest): string {
  const subject = `${id}.${requestedAt.getTime()}`;
  return `${subject}.${signConfirmation(subject)}`;
}

export function readConfirmationToken(token: string): ConfirmationRequest | null {
  const match = confirmationPattern.exec(token);
  if (!match) return null;
  const [, id = "", requestedAt = "", signature = ""] = match;
  return safeEqual(signature, signConfirmation(`${id}.${requestedAt}`))
    ? { id, requestedAt: new Date(Number(requestedAt)) }
    : null;
}

export const unsubscribeUrl = (subscriber: Subscriber) =>
  absoluteUrl(`${newsletterPaths.unsubscribe}/${unsubscribeToken(subscriber)}`);

export const confirmationUrl = (request: ConfirmationRequest) =>
  absoluteUrl(`${newsletterPaths.confirm}/${confirmationToken(request)}`);
