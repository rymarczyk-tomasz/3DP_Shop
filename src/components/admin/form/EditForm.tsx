import type { ReactNode } from "react";
import { BackLink } from "@/components/shop/BackLink";
import { Button } from "@/components/ui/Button";
import { PageHeading } from "@/components/ui/Heading";
import { StatusLine } from "@/components/ui/StatusLine";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { NewTabLink } from "@/components/ui/TextLink";
import { adminFormContent as content } from "@/content/pl/admin-form";
import type { useSaveForm } from "./use-save-form";

type EditFormProps = {
  save: ReturnType<typeof useSaveForm>;
  title: string;
  // Not on a page of the menu.
  back?: { href: string; label: string };
  // The button that adds something new.
  addLabel?: string;
  // What „Podgląd” opens: the address in the shop, or a preview when customers cannot see it yet.
  shopPath?: string | null;
  uploading?: boolean;
  // Something else is running, such as the deletion.
  busy?: boolean;
  // The wide column and the narrow one.
  main: ReactNode;
  side: ReactNode;
};

// The page of a product, a category, a promotion or some settings in the panel: two columns of
// sections and the bar that saves them, always at the bottom of the screen.
export function EditForm({
  save,
  title,
  back,
  addLabel,
  shopPath = null,
  uploading = false,
  busy = false,
  main,
  side,
}: EditFormProps) {
  const { isNew, saving, stale, status, unsaved, onSubmit } = save;
  const submitLabel = (isNew && addLabel) || content.save;
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      // A focused field scrolls clear of the bar at the top and the one at the bottom.
      className="flex flex-col gap-5 [&_:is(input,select,textarea,button)]:scroll-mt-20 [&_:is(input,select,textarea,button)]:scroll-mb-32"
    >
      <div>
        {back && <BackLink href={back.href} label={back.label} />}
        <PageHeading size="panel">{title}</PageHeading>
      </div>

      {/* Nothing can be typed while the save runs: it would be lost with the answer. */}
      <div
        inert={saving}
        className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]"
      >
        <div className="flex min-w-0 flex-col gap-4">{main}</div>
        <div className="flex min-w-0 flex-col gap-4">{side}</div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-border bg-admin-bg px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mr-auto w-full min-w-0 empty:hidden sm:w-auto">
          {status ? (
            <StatusLine status={status} />
          ) : (
            unsaved && <p className="text-muted">{content.unsaved}</p>
          )}
          {stale && (
            <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
              {content.reload}
            </Button>
          )}
        </div>
        {shopPath && (
          <NewTabLink href={shopPath} label={content.preview} hint={content.previewHint} />
        )}
        <SubmitButton disabled={saving || uploading || busy}>
          {saving ? content.saving : uploading ? content.upload.pending : submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
