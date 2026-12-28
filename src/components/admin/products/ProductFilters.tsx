"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { TextLink } from "@/components/ui/TextLink";
import {
  adminProductsContent,
  productListParams as params,
  productStockSlugs,
  productVisibilitySlugs,
} from "@/content/pl/admin-products";
import { productsHref } from "@/lib/admin/product-paths";
import { adminPaths } from "@/content/pl/admin";
import type { AdminCategoryOption, AdminProductFilter } from "@/lib/types/admin-products";

const { filters: content } = adminProductsContent;

// The options of a filter as [value in the address, label].
function optionsOf<K extends string>(slugs: Record<K, string>, labels: Record<K, string>) {
  return (Object.keys(slugs) as K[]).map((key) => ({ value: slugs[key], label: labels[key] }));
}

type ProductFiltersProps = {
  filter: AdminProductFilter;
  categories: readonly AdminCategoryOption[];
};

// A plain GET form: a select filters at once, the phrase after Enter or the button.
export function ProductFilters({ filter, categories }: ProductFiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const href = productsHref({ ...filter, page: 1 });

  // "Back" and "Wyczyść filtry" change the address without the form. The fields follow it in
  // place, so the one in use keeps the focus.
  useEffect(() => {
    const query = new URL(href, window.location.origin).searchParams;
    for (const field of formRef.current?.elements ?? []) {
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) {
        field.value = query.get(field.name) ?? "";
      }
    }
  }, [href]);

  function apply(form: HTMLFormElement) {
    const query = new URLSearchParams();
    for (const [name, value] of new FormData(form)) {
      if (typeof value === "string" && value.trim()) query.set(name, value.trim());
    }
    startTransition(() => {
      router.push(query.size > 0 ? `${adminPaths.products}?${query}` : adminPaths.products);
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    apply(event.currentTarget);
  }

  const selects = [
    {
      name: params.category,
      label: content.category,
      all: content.allCategories,
      value: filter.categorySlug,
      options: categories.map(({ slug, name }) => ({ value: slug, label: name })),
    },
    {
      name: params.stock,
      label: content.stock,
      all: content.allStock,
      value: filter.stock && productStockSlugs[filter.stock],
      options: optionsOf(productStockSlugs, content.stockOptions),
    },
    {
      name: params.visibility,
      label: content.visibility,
      all: content.allVisibility,
      value: filter.visibility && productVisibilitySlugs[filter.visibility],
      options: optionsOf(productVisibilitySlugs, content.visibilityOptions),
    },
  ];

  return (
    <form
      ref={formRef}
      role="search"
      aria-label={content.label}
      action={adminPaths.products}
      onSubmit={submit}
      aria-busy={pending}
      className="grid items-end gap-3 sm:grid-cols-3 xl:grid-cols-[minmax(0,1fr)_repeat(3,12rem)]"
    >
      <div className="flex items-end gap-2 sm:col-span-3 xl:col-span-1">
        <div className="min-w-0 flex-1">
          <Input
            type="search"
            name={params.phrase}
            label={content.search}
            placeholder={content.placeholder}
            defaultValue={filter.phrase}
            maxLength={100}
            autoComplete="off"
            enterKeyHint="search"
          />
        </div>
        <Button type="submit" variant="secondary">
          <Search aria-hidden className="size-5" />
          <span className="sr-only sm:not-sr-only">{content.submit}</span>
        </Button>
      </div>
      {selects.map(({ name, label, all, value, options }) => (
        <Select
          key={name}
          name={name}
          label={label}
          defaultValue={value ?? ""}
          onChange={(event) => event.currentTarget.form && apply(event.currentTarget.form)}
        >
          <option value="">{all}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ))}
      {href !== adminPaths.products && (
        <TextLink href={adminPaths.products} className="justify-self-start sm:col-span-full">
          {content.clear}
        </TextLink>
      )}
    </form>
  );
}
