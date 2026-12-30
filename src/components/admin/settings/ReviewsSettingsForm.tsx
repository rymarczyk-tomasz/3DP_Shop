"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminPaths } from "@/content/pl/admin";
import { adminReviewsContent } from "@/content/pl/admin-reviews";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { updateReviewsSettings } from "@/lib/admin/settings-actions";
import type { AdminReviewsForm } from "@/lib/types/admin-settings";
import { reviewsFormSchema, type ReviewsFormData } from "@/lib/validation/reviews-form";

const { settings: content } = adminReviewsContent;

export function ReviewsSettingsForm({ version, values }: AdminReviewsForm) {
  const form = useForm<ReviewsFormData>({
    resolver: zodResolver(reviewsFormSchema),
    defaultValues: values,
  });
  const save = useSaveForm({
    form,
    version,
    errors: settingsActionErrors,
    staleRefusal: "settings_changed",
    update: (reviews, openedVersion) => updateReviewsSettings({ version: openedVersion, reviews }),
  });
  return (
    <EditForm
      save={save}
      title={content.title}
      back={{ href: adminPaths.settings, label: settingsFormContent.back }}
      shopPath="/"
      main={
        <>
          <p className="text-muted">{content.intro}</p>
          <SectionCard title={content.consent.title}>
            <SwitchField form={form} name="collectConsent" label={content.consent.label} />
            <p className="text-sm text-muted">{content.consent.text}</p>
          </SectionCard>
          <SectionCard title={content.reviews.title}>
            <SwitchField form={form} name="enabled" label={content.reviews.label} />
            <p className="text-sm text-muted">{content.reviews.text}</p>
            <p className="text-sm text-muted">{content.reviews.late}</p>
            <p className="text-sm text-muted">{content.reviews.off}</p>
          </SectionCard>
        </>
      }
      side={null}
    />
  );
}
