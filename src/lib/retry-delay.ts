const minuteMs = 60 * 1000;
const maxDelayMs = 6 * 60 * minuteMs;

// How long the retry job waits after so many calls to an operator without a clear answer.
export function retryDelayMs(attempts: number): number {
  return Math.min(2 ** attempts * minuteMs, maxDelayMs);
}
