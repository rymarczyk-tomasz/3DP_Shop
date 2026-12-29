// The time now, for work that waits on others and so takes a while: starts from `start`, which tests
// may set, and moves on with the real clock.
export function runningClock(start: Date): () => Date {
  const startedAt = performance.now();
  return () => new Date(start.getTime() + (performance.now() - startedAt));
}
