"use client";

import { useMemo, useSyncExternalStore } from "react";
import { consentCookieConfig, consentValue, parseConsent, type ConsentChoice } from "./consent";

// The choice from the cookie and whether the settings are open. The shop layout is static, so the
// browser reads the cookie after the page has loaded; the server HTML never has the banner.

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readCookie(): string {
  const start = `${consentCookieConfig().name}=`;
  const cookie = document.cookie.split("; ").find((entry) => entry.startsWith(start));
  return cookie?.slice(start.length) ?? "";
}

// `undefined` until the browser has taken over the page.
export function useConsentChoice(): ConsentChoice | null | undefined {
  const value = useSyncExternalStore<string | undefined>(subscribe, readCookie, () => undefined);
  return useMemo(() => (value === undefined ? undefined : parseConsent(value)), [value]);
}

export const consentChanged = emit;

// A withdrawal has to work also when the server does not answer.
export function saveRefusalHere(choice: ConsentChoice): void {
  const { name, options } = consentCookieConfig();
  const attributes = `path=/; max-age=${options.maxAge}; samesite=lax${options.secure ? "; secure" : ""}`;
  document.cookie = `${name}=${consentValue({ ...choice, granted: false })}; ${attributes}`;
  emit();
}

// The button that opened the settings gets the focus back when they close.
let openedBy: HTMLElement | null = null;

export function openConsentSettings(opener: HTMLElement): void {
  openedBy = opener;
  emit();
}

export function closeConsentSettings(): void {
  const opener = openedBy;
  openedBy = null;
  emit();
  opener?.focus();
}

export function useConsentSettingsOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => openedBy !== null,
    () => false,
  );
}
