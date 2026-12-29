"use client";

import { useMemo, useSyncExternalStore } from "react";
import { consentCookieConfig, consentValue, parseConsent, type ConsentChoice } from "./consent";

// The choice from the cookie and whether the settings are open. The shop layout is static, so the
// browser reads the cookie after the page has loaded; the server HTML never has the banner.

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

// The other tabs of the shop have to obey a withdrawal too.
let tabs: BroadcastChannel | null = null;

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) {
    tabs = new BroadcastChannel("cookie-consent");
    tabs.onmessage = emit;
    // The cookie may have expired or been deleted in the meantime.
    document.addEventListener("visibilitychange", emit);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    tabs?.close();
    tabs = null;
    document.removeEventListener("visibilitychange", emit);
  };
}

export function readConsentCookie(): string {
  const start = `${consentCookieConfig().name}=`;
  const cookie = document.cookie.split("; ").find((entry) => entry.startsWith(start));
  return cookie?.slice(start.length) ?? "";
}

// `undefined` until the browser has taken over the page.
export function useConsentChoice(): ConsentChoice | null | undefined {
  const value = useSyncExternalStore<string | undefined>(
    subscribe,
    readConsentCookie,
    () => undefined,
  );
  return useMemo(() => (value === undefined ? undefined : parseConsent(value)), [value]);
}

export function consentChanged(): void {
  emit();
  tabs?.postMessage("changed");
}

// A withdrawal works at once, before the server hears about it. CookieConsent sends it on.
export function withdrawHere(choice: ConsentChoice): void {
  const { name, options } = consentCookieConfig();
  const attributes = `path=/; max-age=${options.maxAge}; samesite=lax${options.secure ? "; secure" : ""}`;
  document.cookie = `${name}=${consentValue({ ...choice, granted: false, unsaved: true })}; ${attributes}`;
  consentChanged();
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
