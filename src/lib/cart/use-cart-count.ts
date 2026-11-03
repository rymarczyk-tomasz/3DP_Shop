"use client";

import { useSyncExternalStore } from "react";

// The count stays client-side so the shop layout never reads cookies and catalogue pages can
// remain static. Cart actions push the new count through setCartCount().

let count = 0;
let requested = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function setCartCount(next: number): void {
  requested = true;
  if (next !== count) {
    count = next;
    emit();
  }
}

async function fetchCount(): Promise<void> {
  try {
    const response = await fetch("/api/cart/count", { cache: "no-store" });
    if (!response.ok) return;
    const data: unknown = await response.json();
    if (typeof data === "object" && data && "count" in data && typeof data.count === "number") {
      setCartCount(data.count);
    }
  } catch {
    // The badge keeps its last value; the cart page always shows the real state.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!requested) {
    requested = true;
    void fetchCount();
  }
  return () => listeners.delete(listener);
}

export function useCartCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => count,
    () => 0,
  );
}
