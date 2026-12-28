import dynamic from "next/dynamic";
import { useId } from "react";
import { Controller, useWatch } from "react-hook-form";
import { FieldError } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { productFormContent } from "@/content/pl/product-form";
import { productPath } from "@/lib/catalog/navigation";
import { fieldProps } from "@/lib/form-field";
import { slugify } from "@/lib/slug";
import type { FormSectionProps } from "./product-form-type";

const { basics: content, editor } = productFormContent;

// The editor is a large library, so it loads apart from the page. It needs a browser.
const RichTextEditor = dynamic(
  () => import("./RichTextEditor").then((module) => module.RichTextEditor),
  {
    ssr: false,
    loading: () => (
      <p className="flex min-h-64 items-center justify-center rounded-field border border-border-strong bg-bg text-muted">
        {editor.loading}
      </p>
    ),
  },
);

export function BasicsSection({ form, published }: FormSectionProps & { published: boolean }) {
  const labelId = useId();
  const [name, slug] = useWatch({ control: form.control, name: ["name", "slug"] });
  const generated = productPath(slugify(name) || "…");
  return (
    <SectionCard title={content.title}>
      <Input label={content.name} autoComplete="off" {...fieldProps(form, "name")} />
      <Input
        label={content.slug}
        hint={!slug ? content.slugNew(generated) : published ? content.slugSaved : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        {...fieldProps(form, "slug")}
      />
      <Controller
        control={form.control}
        name="description"
        render={({ field, fieldState }) => (
          <div className="flex flex-col gap-1.5">
            <span id={labelId} className="text-sm font-semibold">
              {content.description}
            </span>
            <RichTextEditor
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              labelId={labelId}
              errorId={fieldState.error && `${labelId}-error`}
            />
            {fieldState.error && (
              <FieldError id={`${labelId}-error`}>{fieldState.error.message}</FieldError>
            )}
          </div>
        )}
      />
    </SectionCard>
  );
}
