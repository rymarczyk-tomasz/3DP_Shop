import { useWatch } from "react-hook-form";
import { Input } from "@/components/ui/Input";
import { adminFormContent } from "@/content/pl/admin-form";
import { fieldProps } from "@/lib/form-field";
import { slugify } from "@/lib/slug";
import { formPart, type FormWith } from "./form-part";

const { slug: content } = adminFormContent;

type SlugPart = { name: string; slug: string };

type SlugFieldProps<Whole extends SlugPart, Output> = {
  form: FormWith<Whole, Output>;
  // The address of the page with this slug.
  pathOf: (slug: string) => string;
  // Customers know the present address, so a change leaves a redirect.
  published: boolean;
};

export function SlugField<Whole extends SlugPart, Output>({
  form: whole,
  pathOf,
  published,
}: SlugFieldProps<Whole, Output>) {
  const form = formPart<SlugPart>()(whole);
  const [name, slug] = useWatch({ control: form.control, name: ["name", "slug"] });
  const generated = pathOf(slugify(name) || "…");
  return (
    <Input
      label={content.label}
      hint={!slug ? content.generated(generated) : published ? content.redirects : undefined}
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      {...fieldProps(form, "slug")}
    />
  );
}
