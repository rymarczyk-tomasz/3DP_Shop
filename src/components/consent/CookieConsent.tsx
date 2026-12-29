"use client";

import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { TextLink } from "@/components/ui/TextLink";
import { cookieContent as content } from "@/content/pl/cookies";
import type { AnalyticsConfig } from "@/lib/analytics/config";
import { consentVersion } from "@/lib/analytics/consent";
import { isMeasuredPath } from "@/lib/analytics/measured-pages";
import { forgetAnalytics, isTracking, trackPage } from "@/lib/analytics/tracker";
import {
  closeConsentSettings,
  consentChanged,
  readConsentCookie,
  useConsentChoice,
  useConsentSettingsOpen,
  withdrawHere,
} from "@/lib/analytics/use-consent";

async function sendChoice(version: string, granted: boolean): Promise<boolean> {
  const answer = await fetch("/api/consent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version, granted }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  return answer?.ok ?? false;
}

// Whether the server recorded the choice; it also sets the cookie then. The tabs take turns, and one
// whose question has been answered meanwhile sends nothing. So a late answer to a consent cannot
// undo a withdrawal, and one withdrawal is recorded once.
async function saveChoice(version: string, granted: boolean): Promise<boolean> {
  const asked = readConsentCookie();
  const inTurn = async () => readConsentCookie() !== asked || (await sendChoice(version, granted));
  // Missing without HTTPS, as in development on a phone.
  const recorded = await (navigator.locks?.request("cookie-consent", inTurn) ?? inTurn());
  if (recorded) consentChanged();
  return recorded;
}

// The question about analytics and, after a yes, the analytics themselves. Only the shop layout has
// it, and only when a service is configured: without one the shop has nothing to ask about.
export function CookieConsent({ config }: { config: AnalyticsConfig }) {
  const pathname = usePathname();
  const saved = useConsentChoice();
  const settingsOpen = useConsentSettingsOpen();
  // A refusal the server could not save: do not ask again until the next full load.
  const [refusedForNow, setRefusedForNow] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const version = consentVersion(config);
  const choice = saved?.version === version ? saved : null;
  const granted = choice?.granted ?? false;

  useEffect(() => {
    if (granted) {
      trackPage(config);
    } else if (saved !== undefined && isTracking()) {
      // Withdrawn, here or in another tab. The page starts again without the script.
      forgetAnalytics();
      window.location.reload();
    }
  }, [granted, saved, config, pathname]);

  // After a withdrawal, and on the next pages until the server has it.
  const unsaved = choice?.unsaved ?? false;
  useEffect(() => {
    if (unsaved && !isTracking()) void saveChoice(version, false);
  }, [unsaved, version]);

  useEffect(() => {
    if (settingsOpen) headingRef.current?.focus();
  }, [settingsOpen]);

  const unanswered = saved !== undefined && !choice && !refusedForNow && isMeasuredPath(pathname);
  if (!unanswered && !settingsOpen) return null;

  function close() {
    setFailed(false);
    closeConsentSettings();
  }

  async function decide(next: boolean) {
    if (choice?.granted === next) return close();
    if (choice && !next) {
      forgetAnalytics();
      withdrawHere(choice);
      return close();
    }
    setPending(true);
    setFailed(false);
    const recorded = await saveChoice(version, next);
    setPending(false);
    if (!recorded && next) return setFailed(true);
    setRefusedForNow(!recorded);
    close();
  }

  return (
    <section
      aria-labelledby="cookie-consent-title"
      data-cookie-consent
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] print:hidden"
    >
      <div className="mx-auto max-h-[70dvh] max-w-3xl overflow-y-auto rounded-card border border-border-strong bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="cookie-consent-title"
            ref={headingRef}
            tabIndex={-1}
            className="font-display text-2xl uppercase"
          >
            {content.title}
          </h2>
          {settingsOpen && (
            <IconButton variant="ghost" label={content.close} onClick={close}>
              <X aria-hidden className="size-5" />
            </IconButton>
          )}
        </div>
        <p className="mt-1 text-sm">{content.question(content.services[config.provider])}</p>
        {choice && (
          <p className="mt-2 text-sm text-muted">
            {content.current[granted ? "granted" : "denied"]} {content.recordId(choice.id)}
          </p>
        )}
        {failed && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {content.failed}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {/* The same look and size: refusing is as easy as agreeing. */}
          <div className="grid w-full grid-cols-2 gap-2 sm:w-auto">
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => void decide(false)}
            >
              {content.refuse}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => void decide(true)}
            >
              {content.accept}
            </Button>
          </div>
          <TextLink href="/polityka-cookies" className="text-sm">
            {content.policy}
          </TextLink>
        </div>
      </div>
    </section>
  );
}
