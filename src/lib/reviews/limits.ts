// What fits into a review. Apart from rules.ts, because the form needs it in the browser.

export const maxAuthorNameLength = 40;
export const maxReviewLength = 2000;

// Starts with a letter, so neither an e-mail address nor a phone number fits.
export const authorNamePattern = /^\p{L}[\p{L}\p{M}\p{N} .'’-]*$/u;

// The first name alone, which the customer may change. Nothing when it does not look like one.
export function defaultAuthorName(customerName: string): string {
  const [first = ""] = customerName.trim().split(/\s+/);
  return first.length <= maxAuthorNameLength && authorNamePattern.test(first) ? first : "";
}
