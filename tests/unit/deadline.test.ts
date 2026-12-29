import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeadlineError, withDeadline } from "@/lib/deadline";

describe("withDeadline", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("returns the result that arrives in time and leaves no timer behind", async () => {
    await expect(withDeadline(Promise.resolve("ok"), 1000)).resolves.toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("passes on the error of the work", async () => {
    await expect(withDeadline(Promise.reject(new Error("refused")), 1000)).rejects.toThrow(
      "refused",
    );
  });

  it("gives up after the deadline", async () => {
    const result = expect(withDeadline(new Promise(() => undefined), 1000)).rejects.toThrow(
      DeadlineError,
    );
    await vi.advanceTimersByTimeAsync(1000);
    await result;
  });
});
