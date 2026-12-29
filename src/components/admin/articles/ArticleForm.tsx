"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { ProductChoices } from "@/components/admin/form/ProductChoices";
import { RichTextField } from "@/components/admin/form/RichTextField";
import { SeoSection } from "@/components/admin/form/SeoSection";
import { SinglePhoto } from "@/components/admin/form/SinglePhoto";
import { SlugField } from "@/components/admin/form/SlugField";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { FieldError } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminPaths } from "@/content/pl/admin";
import { articleActionErrors } from "@/content/pl/admin-articles";
import { articleFormContent as content } from "@/content/pl/article-form";
import { createArticle, updateArticle } from "@/lib/admin/article-actions";
import { articleEditPath } from "@/lib/admin/article-paths";
import { fieldProps } from "@/lib/form-field";
import { articlePath } from "@/lib/guide/paths";
import { siteName } from "@/lib/seo/site";
import type { ProductChoice } from "@/lib/types/admin";
import type { AdminArticleFormData } from "@/lib/types/admin-articles";
import {
  articleFormSchema,
  type ArticleFormData,
  type ArticleFormInput,
} from "@/lib/validation/article-form";

const emptyArticle: ArticleFormInput = {
  name: "",
  slug: "",
  lead: "",
  body: null,
  coverUrl: "",
  coverAlt: "",
  author: siteName,
  topics: "",
  productIds: [],
  published: false,
  seoTitle: "",
  seoDescription: "",
};

type ArticleFormProps = {
  // Null adds a new one.
  article: AdminArticleFormData | null;
  products: readonly ProductChoice[];
  // The page was opened right after the article was added.
  justAdded?: boolean;
};

export function ArticleForm({ article, products, justAdded = false }: ArticleFormProps) {
  const form = useForm<ArticleFormInput, unknown, ArticleFormData>({
    resolver: zodResolver(articleFormSchema),
    mode: "onTouched",
    defaultValues: article?.values ?? emptyArticle,
  });
  const [uploading, setUploading] = useState(false);
  const coverUrl = useWatch({ control: form.control, name: "coverUrl" });
  const save = useSaveForm({
    form,
    version: article?.version ?? null,
    added: justAdded ? content.added : null,
    errors: articleActionErrors,
    fieldOf: { slug_taken: "slug", slug_redirected: "slug" },
    staleRefusal: "article_changed",
    create: async (values) => {
      const result = await createArticle({ article: values });
      if (!result.ok) return result;
      return { ok: true, data: { href: `${articleEditPath(result.data.articleId)}?dodano=1` } };
    },
    update: (values, version) =>
      updateArticle({ articleId: article?.id, version, article: values }),
  });
  const productsError = form.formState.errors.productIds?.message;

  return (
    <EditForm
      save={save}
      title={article ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.guide, label: content.back }}
      addLabel={content.add}
      shopPath={article?.published ? article.shopPath : null}
      uploading={uploading}
      main={
        <SectionCard title={content.text.title}>
          <Input label={content.text.name} autoComplete="off" {...fieldProps(form, "name")} />
          <SlugField form={form} pathOf={articlePath} published={article?.wasPublished ?? false} />
          <Textarea
            label={content.text.lead}
            hint={content.text.leadHint}
            {...fieldProps(form, "lead")}
          />
          <RichTextField
            form={form}
            name="body"
            kind="article"
            label={content.text.body}
            hint={content.text.bodyHint}
          />
        </SectionCard>
      }
      side={
        <>
          <SectionCard title={content.visibility.title}>
            <SwitchField form={form} name="published" label={content.visibility.published} />
            <p className="text-sm text-muted">{content.visibility.note}</p>
          </SectionCard>
          <SectionCard title={content.details.title}>
            <Input
              label={content.details.author}
              hint={content.details.authorHint}
              autoComplete="off"
              {...fieldProps(form, "author")}
            />
            <Input
              label={content.details.topics}
              hint={content.details.topicsHint}
              autoComplete="off"
              {...fieldProps(form, "topics")}
            />
          </SectionCard>
          <SectionCard title={content.cover.title}>
            <SinglePhoto
              folder="articles"
              texts={content.cover}
              frameClassName="aspect-video w-full"
              sizes="(min-width: 1280px) 22rem, 100vw"
              url={coverUrl}
              onUrl={(url) => {
                form.setValue("coverUrl", url, { shouldDirty: true });
                // The description goes with the photo.
                if (!url) form.setValue("coverAlt", "", { shouldDirty: true });
              }}
              uploading={uploading}
              onUploading={setUploading}
            />
            {coverUrl && (
              <Input
                label={content.cover.alt}
                hint={content.cover.altHint}
                autoComplete="off"
                {...fieldProps(form, "coverAlt")}
              />
            )}
          </SectionCard>
          <SectionCard title={content.products.title}>
            <p className="text-sm text-muted">
              {products.length > 0 ? content.products.hint : content.products.empty}
            </p>
            {products.length > 0 && (
              <ProductChoices
                label={content.products.label}
                products={products}
                chosen={article?.values.productIds ?? []}
                errorId={productsError && "products-error"}
                field={form.register("productIds")}
              />
            )}
            {productsError && <FieldError id="products-error">{productsError}</FieldError>}
          </SectionCard>
          <SeoSection form={form} texts={content.seo} />
        </>
      }
    />
  );
}
