// After this many files that could not be deleted the storage is taken for down.
const maxFailures = 10;

// Deletes files one by one and counts the deleted ones. One unreachable file must not stop the
// rest, and its row stays for the next run of the retention job.
export async function removeEach<T>(
  items: readonly T[],
  remove: (item: T) => Promise<boolean>,
): Promise<number> {
  let removed = 0;
  let failures = 0;
  for (const item of items) {
    try {
      if (await remove(item)) removed += 1;
    } catch (error) {
      console.error("[media] cleanup failed", error instanceof Error ? error.name : "unknown");
      failures += 1;
      if (failures >= maxFailures) break;
    }
  }
  return removed;
}
