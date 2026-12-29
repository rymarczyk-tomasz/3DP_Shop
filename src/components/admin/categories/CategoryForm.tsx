"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { EditForm } from "@/components/admin/form/EditForm";
import { FaqFields } from "@/components/admin/form/FaqFields";
import { RichTextField } from "@/components/admin/form/RichTextField";
import { SeoSection } from "@/components/admin/form/SeoSection";
import { SinglePhoto } from "@/components/admin/form/SinglePhoto";
import { SlugField } from "@/components/admin/form/SlugField";
import { SwitchField } from "@/components/admin/form/SwitchField";
import { useSaveForm } from "@/components/admin/form/use-save-form";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { Textarea } from "@/components/ui/Textarea";
import { adminPaths } from "@/content/pl/admin";
import { adminCategoriesContent, categoryActionErrors } from "@/content/pl/admin-categories";
import { categoryFormContent as content } from "@/content/pl/category-form";
import { createCategory, updateCategory } from "@/lib/admin/category-actions";
import { categoryEditPath } from "@/lib/admin/category-paths";
import { categoryPath, foldedMenus } from "@/lib/catalog/navigation";
import { fieldProps } from "@/lib/form-field";
import type { AdminCategoryFormData, AdminMenuCategory } from "@/lib/types/admin-categories";
import {
  categoryFormSchema,
  type CategoryFormData,
  type CategoryFormInput,
} from "@/lib/validation/category-form";

const emptyCategory: CategoryFormInput = {
  name: "",
  slug: "",
  tileSubtitle: "",
  description: "",
  longDescription: null,
  imageUrl: "",
  faqs: [],
  showInNav: true,
  showOnHome: true,
  seoTitle: "",
  seoDescription: "",
};

type CategoryFormProps = {
  // Null adds a new one.
  category: AdminCategoryFormData | null;
  // Every saved category, for the preview of the menu.
  menu: readonly AdminMenuCategory[];
  // The page was opened right after the category was added.
  justAdded?: boolean;
};

export function CategoryForm({ category, menu, justAdded = false }: CategoryFormProps) {
  const form = useForm<CategoryFormInput, unknown, CategoryFormData>({
    resolver: zodResolver(categoryFormSchema),
    mode: "onTouched",
    defaultValues: category?.values ?? emptyCategory,
  });
  const [uploading, setUploading] = useState(false);
  const imageUrl = useWatch({ control: form.control, name: "imageUrl" });
  const save = useSaveForm({
    form,
    version: category?.version ?? null,
    added: justAdded ? content.added : null,
    errors: categoryActionErrors,
    fieldOf: { slug_taken: "slug", slug_redirected: "slug" },
    staleRefusal: "category_changed",
    create: async (values) => {
      const result = await createCategory({ category: values });
      if (!result.ok) return result;
      return { ok: true, data: { href: `${categoryEditPath(result.data.categoryId)}?dodano=1` } };
    },
    update: (values, version) =>
      updateCategory({ categoryId: category?.id, version, category: values }),
  });

  // The menu as it would be after this save.
  const [name, showInNav] = useWatch({ control: form.control, name: ["name", "showInNav"] });
  const own = { id: category?.id ?? "", slug: "", name: name.trim(), showInNav };
  const menuNotice =
    showInNav &&
    adminCategoriesContent.menuPreview(
      foldedMenus(
        category ? menu.map((item) => (item.id === category.id ? own : item)) : [...menu, own],
      ),
    );

  return (
    <EditForm
      save={save}
      title={category ? content.editTitle : content.addTitle}
      back={{ href: adminPaths.categories, label: content.back }}
      addLabel={content.add}
      shopPath={category?.shopPath ?? null}
      uploading={uploading}
      main={
        <>
          <SectionCard title={content.basics.title}>
            <Input
              label={content.basics.name}
              hint={content.basics.nameHint}
              autoComplete="off"
              {...fieldProps(form, "name")}
            />
            <SlugField form={form} pathOf={categoryPath} published={category !== null} />
            <Textarea
              label={content.basics.description}
              hint={content.basics.descriptionHint}
              {...fieldProps(form, "description")}
            />
            <RichTextField
              form={form}
              name="longDescription"
              label={content.basics.longDescription}
              hint={content.basics.longDescriptionHint}
            />
          </SectionCard>
          <FaqFields form={form} empty={content.faqEmpty} />
        </>
      }
      side={
        <>
          <SectionCard title={content.visibility.title}>
            <div className="flex flex-col">
              <SwitchField form={form} name="showInNav" label={content.visibility.showInNav} />
              <SwitchField form={form} name="showOnHome" label={content.visibility.showOnHome} />
            </div>
            {menuNotice && <FormAlert tone="info">{menuNotice}</FormAlert>}
            <p className="text-sm text-muted">{content.visibility.note}</p>
          </SectionCard>
          <SectionCard title={content.tile.title}>
            <Input
              label={content.tile.subtitle}
              hint={content.tile.subtitleHint}
              autoComplete="off"
              {...fieldProps(form, "tileSubtitle")}
            />
            {/* Decoration next to the name, so it needs no description. */}
            <SinglePhoto
              folder="categories"
              texts={content.tile.photo}
              // As big as on the tile.
              frameClassName="size-[68px]"
              sizes="68px"
              url={imageUrl}
              onUrl={(url) => form.setValue("imageUrl", url, { shouldDirty: true })}
              uploading={uploading}
              onUploading={setUploading}
            />
          </SectionCard>
          <SeoSection form={form} texts={content.seo} />
        </>
      }
    />
  );
}
