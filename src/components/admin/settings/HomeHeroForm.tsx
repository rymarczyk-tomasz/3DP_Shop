"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { SinglePhoto } from "@/components/admin/form/SinglePhoto";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminPaths } from "@/content/pl/admin";
import { homeHeroFormContent as content } from "@/content/pl/home-hero-form";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { updateHomeHero } from "@/lib/admin/settings-actions";
import { fieldProps } from "@/lib/form-field";
import { homeMediaFolder, type HomeHero } from "@/lib/settings/home-hero";
import type { AdminHomeHeroForm } from "@/lib/types/admin-settings";
import { homeHeroFormSchema, type HomeHeroFormInput } from "@/lib/validation/home-hero-form";

const { text, buttons, photo } = content;

export function HomeHeroForm({ version, values }: AdminHomeHeroForm) {
  const form = useForm<HomeHeroFormInput, unknown, HomeHero>({
    resolver: zodResolver(homeHeroFormSchema),
    mode: "onTouched",
    defaultValues: values,
  });
  const [uploading, setUploading] = useState(false);
  const photoUrl = useWatch({ control: form.control, name: "photoUrl" });
  const save = useSaveForm({
    form,
    version,
    errors: settingsActionErrors,
    staleRefusal: "settings_changed",
    update: (hero, openedVersion) => updateHomeHero({ version: openedVersion, hero }),
  });
  return (
    <EditForm
      save={save}
      title={content.title}
      back={{ href: adminPaths.settings, label: settingsFormContent.back }}
      shopPath="/"
      uploading={uploading}
      main={
        <>
          <SectionCard title={text.title}>
            <Input label={text.headline} autoComplete="off" {...fieldProps(form, "headline")} />
            <Input
              label={text.headlineAccent}
              hint={text.headlineAccentHint}
              autoComplete="off"
              {...fieldProps(form, "headlineAccent")}
            />
            <Textarea label={text.description} {...fieldProps(form, "description")} />
          </SectionCard>
          <SectionCard title={buttons.title}>
            <p className="text-sm text-muted">{buttons.intro}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={buttons.primaryLabel}
                autoComplete="off"
                {...fieldProps(form, "primary.label")}
              />
              <Input
                label={buttons.primaryHref}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                {...fieldProps(form, "primary.href")}
              />
              <Input
                label={buttons.secondaryLabel}
                autoComplete="off"
                {...fieldProps(form, "secondary.label")}
              />
              <Input
                label={buttons.secondaryHref}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                {...fieldProps(form, "secondary.href")}
              />
            </div>
            <p className="text-sm text-muted">{buttons.secondaryHint}</p>
          </SectionCard>
        </>
      }
      side={
        <SectionCard title={photo.title}>
          <SinglePhoto
            folder={homeMediaFolder}
            texts={photo}
            frameClassName="aspect-5/4 w-full"
            sizes="(min-width: 1280px) 22rem, 100vw"
            url={photoUrl}
            onUrl={(url) => {
              form.setValue("photoUrl", url, { shouldDirty: true });
              // It described the photo that was there before.
              form.setValue("photoAlt", "", { shouldDirty: true });
            }}
            uploading={uploading}
            onUploading={setUploading}
          />
          {photoUrl && (
            <Input
              label={photo.alt}
              hint={photo.altHint}
              autoComplete="off"
              {...fieldProps(form, "photoAlt")}
            />
          )}
        </SectionCard>
      }
    />
  );
}
