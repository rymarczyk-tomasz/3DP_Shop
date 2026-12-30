// Apart from access-token.ts, because the checkout form needs it in the browser and node:crypto would
// come along as 450 kB of replacement code.
export function orderPagePath(accessToken: string): string {
  return `/zamowienie/${accessToken}`;
}

// "Odstąp od umowy" of one order, for a guest.
export function orderWithdrawalPath(accessToken: string): string {
  return `${orderPagePath(accessToken)}/odstapienie`;
}

export function orderComplaintPath(accessToken: string): string {
  return `${orderPagePath(accessToken)}/reklamacja`;
}

export function orderReviewPath(accessToken: string): string {
  return `${orderPagePath(accessToken)}/opinia`;
}
