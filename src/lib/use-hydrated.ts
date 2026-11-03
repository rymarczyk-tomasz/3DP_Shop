"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// false in the server HTML and during hydration, true once React handles events on the client.
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
