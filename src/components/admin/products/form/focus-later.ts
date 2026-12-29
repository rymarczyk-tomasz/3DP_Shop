import type { RefObject } from "react";

// Focuses an element once the current change is on the screen. For a removed item of a list, whose
// button took the focus with it.
export function focusLater(ref: RefObject<HTMLElement | null>): void {
  setTimeout(() => ref.current?.focus());
}
