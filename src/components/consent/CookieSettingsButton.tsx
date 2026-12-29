"use client";

import { cookieContent } from "@/content/pl/cookies";
import { openConsentSettings } from "@/lib/analytics/use-consent";

// Opens the choice about analytics again. Render it only when the shop has analytics.
export function CookieSettingsButton({ className }: { className: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={(event) => openConsentSettings(event.currentTarget)}
    >
      {cookieContent.settings}
    </button>
  );
}
