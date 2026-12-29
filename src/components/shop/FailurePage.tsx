"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { errorPages } from "@/content/pl/errors";
import { MessagePage } from "./MessagePage";

const { failure } = errorPages;

export type FailurePageProps = { error: unknown; retry: () => void };

function digestOf(error: unknown): string | null {
  const digest = error instanceof Error && "digest" in error ? error.digest : null;
  return typeof digest === "string" ? digest : null;
}

// The error.tsx of a part of the site. It never shows what went wrong, only the number under which
// the server log has it.
export function FailurePage({ error, retry }: FailurePageProps) {
  const digest = digestOf(error);
  return (
    <MessagePage code={failure.code} title={failure.title} text={failure.text}>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => retry()}>{failure.retry}</Button>
        <ButtonLink href="/" variant="secondary">
          {failure.home}
        </ButtonLink>
      </div>
      {digest && <p className="text-sm text-muted">{failure.reference(digest)}</p>}
    </MessagePage>
  );
}
