"use client";

import qrcode from "qrcode-generator";
import { useMemo, useState, type FormEvent } from "react";
import { FormAlert } from "@/components/auth/AuthShell";
import { authErrorMessage } from "@/components/auth/messages";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { authContent } from "@/content/pl/auth";
import { authClient } from "@/lib/auth/client";
import { useHydrated } from "@/lib/use-hydrated";

const { setup: content, validation } = authContent;

type Step =
  | { kind: "password" }
  | { kind: "scan"; totpURI: string; backupCodes: string[] }
  | { kind: "backup"; backupCodes: string[] };

// Drawn in the browser from the otpauth:// address, so the secret never goes to another service.
function qrDataUrl(uri: string): string {
  const qr = qrcode(0, "M");
  qr.addData(uri);
  qr.make();
  return `data:image/svg+xml;utf8,${encodeURIComponent(qr.createSvgTag({ cellSize: 6, margin: 4, scalable: true }))}`;
}

function secretOf(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  // Groups of four, the way authenticator apps show it.
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

export function TwoFactorSetup() {
  const isHydrated = useHydrated();
  const [step, setStep] = useState<Step>({ kind: "password" });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const qr = useMemo(() => (step.kind === "scan" ? qrDataUrl(step.totpURI) : null), [step]);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    setError(null);
    setPending(true);
    const { data, error: enableError } = await authClient.twoFactor.enable({ password });
    setPending(false);
    if (enableError || !data || !("totpURI" in data)) {
      setError(
        enableError?.code === "INVALID_PASSWORD"
          ? content.wrongPassword
          : authErrorMessage(enableError),
      );
      return;
    }
    setStep({ kind: "scan", totpURI: data.totpURI, backupCodes: data.backupCodes });
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.kind !== "scan") return;
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    if (!/^\d{6}$/.test(code)) {
      setError(validation.code);
      return;
    }
    setError(null);
    setPending(true);
    const { error: verifyError } = await authClient.twoFactor.verifyTotp({ code });
    setPending(false);
    if (verifyError) {
      setError(authErrorMessage(verifyError));
      return;
    }
    // Shown once: the server keeps only their hashes.
    setStep({ kind: "backup", backupCodes: step.backupCodes });
  }

  if (step.kind === "backup") {
    return (
      <div className="space-y-4">
        <FormAlert tone="success">{content.enabled}</FormAlert>
        <h2 className="font-display text-[28px] uppercase">{content.backupHeading}</h2>
        <p>{content.backupText}</p>
        <ul className="grid grid-cols-2 gap-2 rounded-option bg-bg p-4 font-mono text-base">
          {step.backupCodes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <Button className="w-full" onClick={() => window.location.replace("/admin")}>
          {content.backupDone}
        </Button>
      </div>
    );
  }

  if (step.kind === "scan") {
    return (
      <form method="post" onSubmit={confirm} className="space-y-4" noValidate>
        <p>{content.scan}</p>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn in the browser
          <img
            src={qr}
            alt={content.qrAlt}
            width={220}
            height={220}
            className="rounded-option bg-white p-2"
          />
        )}
        <p className="text-sm text-muted">{content.manual}</p>
        <p className="font-mono text-base break-all select-all" data-testid="totp-secret">
          {secretOf(step.totpURI)}
        </p>
        {error && <FormAlert tone="error">{error}</FormAlert>}
        <Input
          label={content.code}
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={6}
          required
        />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? content.confirming : content.confirm}
        </Button>
      </form>
    );
  }

  return (
    <form method="post" onSubmit={start} className="space-y-4" noValidate>
      <p>{content.required}</p>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <Input
        label={content.password}
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" className="w-full" disabled={!isHydrated || pending}>
        {pending ? content.starting : content.start}
      </Button>
    </form>
  );
}
