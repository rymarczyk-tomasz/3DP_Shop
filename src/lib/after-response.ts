import { after } from "next/server";

// Runs work after the response is sent, so a slow SMTP server never delays the customer.
// Outside a request, as in integration tests, after() throws and the work runs right away.
export async function runAfterResponse(task: () => Promise<void>): Promise<void> {
  try {
    after(task);
  } catch {
    await task();
  }
}
