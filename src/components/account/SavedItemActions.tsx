"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { accountContent } from "@/content/pl/account";
import { makeDefaultAction, removeSavedAction } from "@/lib/account/actions";
import type { SavedKind } from "@/lib/account/saved-data";

const { common, errors } = accountContent;

// "Ustaw jako domyślny" and a two-step "Usuń" for one saved address, pickup point or company.
export function SavedItemActions({
  kind,
  id,
  isDefault,
  label,
  children,
}: {
  kind: SavedKind;
  id: string;
  isDefault: boolean;
  // Names the item for screen readers, e.g. "Dom, ul. Prosta 1".
  label: string;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => ReturnType<typeof removeSavedAction>) {
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (!result.ok) setError(errors[result.error]);
      else router.refresh();
    } catch {
      setError(errors.server_error);
    } finally {
      setPending(false);
      setConfirming(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {children}
      {!isDefault && (
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          aria-label={`${common.setDefault}: ${label}`}
          onClick={() => run(() => makeDefaultAction(kind, id))}
        >
          {common.setDefault}
        </Button>
      )}
      {confirming ? (
        <>
          <Button
            variant="danger"
            size="sm"
            disabled={pending}
            onClick={() => run(() => removeSavedAction(kind, id))}
          >
            {common.removeConfirm}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            {common.cancel}
          </Button>
        </>
      ) : (
        <Button
          variant="danger"
          size="sm"
          disabled={pending}
          aria-label={`${common.remove}: ${label}`}
          onClick={() => setConfirming(true)}
        >
          {common.remove}
        </Button>
      )}
      {error && (
        <p role="alert" className="basis-full text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
