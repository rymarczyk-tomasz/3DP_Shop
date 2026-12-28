"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { EditForm } from "@/components/admin/form/EditForm";
import { RichTextField } from "@/components/admin/form/RichTextField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { TextLink } from "@/components/ui/TextLink";
import { adminPaths } from "@/content/pl/admin";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { publishLegal, updateLegalDraft } from "@/lib/admin/settings-actions";
import { formatDatePL } from "@/lib/dates";
import { legalSlug, legalTemplates } from "@/lib/legal/documents";
import type { AdminLegalDocument } from "@/lib/types/admin-settings";
import { legalFormSchema } from "@/lib/validation/settings-form";

const { document: content, back } = settingsFormContent;

type FormInput = z.input<typeof legalFormSchema>;

export function LegalDocumentForm({
  kind,
  version,
  content: text,
  hasDraft,
  published,
}: AdminLegalDocument) {
  const { title, path } = legalTemplates[kind];
  const form = useForm<FormInput, unknown, z.output<typeof legalFormSchema>>({
    resolver: zodResolver(legalFormSchema),
    defaultValues: { content: text },
  });
  const save = useSaveForm({
    form,
    version,
    errors: settingsActionErrors,
    staleRefusal: "settings_changed",
    update: (document, openedVersion) =>
      updateLegalDraft({ kind, version: openedVersion, document }),
  });
  const [asking, setAsking] = useState(false);
  const { message, setMessage, pending, run, messageRef } = useAdminAction(settingsActionErrors);

  const publish = () =>
    run(
      () => publishLegal({ kind, version: save.version }),
      (result) => {
        save.setVersion(result.version);
        setAsking(false);
        return content.published;
      },
    );

  return (
    <>
      <EditForm
        save={save}
        title={title}
        back={{ href: adminPaths.settings, label: back }}
        shopPath={path}
        busy={pending}
        main={
          <>
            {published.length === 0 && <FormAlert tone="info">{content.template}</FormAlert>}
            {hasDraft && <FormAlert tone="info">{content.draft}</FormAlert>}
            <SectionCard title={title}>
              <RichTextField form={form} name="content" label={content.editor} />
            </SectionCard>
          </>
        }
        side={
          <>
            <SectionCard title={content.publishTitle}>
              <p className="text-sm text-muted">{content.publishIntro}</p>
              {save.unsaved && <p className="text-sm">{content.saveFirst}</p>}
              <Button
                variant="secondary"
                className="self-start"
                disabled={pending || save.saving || save.unsaved || !hasDraft}
                onClick={() => {
                  setMessage(null);
                  setAsking(true);
                }}
              >
                {content.publish}
              </Button>
              <ActionStatus message={asking ? null : message} messageRef={messageRef} />
            </SectionCard>
            <SectionCard title={content.versions}>
              {published.length === 0 && <p className="text-muted">{content.noVersions}</p>}
              <ul>
                {published.map(({ id, version: label, publishedAt }, index) => (
                  <li key={id} className="flex flex-wrap items-center gap-x-3">
                    <TextLink href={`${adminPaths.legalDocuments}/${legalSlug(kind)}/${id}`}>
                      {label}
                    </TextLink>
                    <span className="text-sm text-muted">
                      {index === 0 ? content.inForce : formatDatePL(publishedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </>
        }
      />
      {/* Outside the form of the page: a dialog has a form of its own. */}
      <ActionDialog
        texts={content.publishDialog}
        open={asking}
        pending={pending}
        message={message}
        onClose={() => setAsking(false)}
        onSubmit={publish}
      />
    </>
  );
}
