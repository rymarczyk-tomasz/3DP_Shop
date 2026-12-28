import { Checkbox } from "@/components/ui/Checkbox";
import { SectionCard } from "@/components/ui/SectionCard";
import { Select } from "@/components/ui/Select";
import { productFormContent } from "@/content/pl/product-form";
import { productBadgeLabels } from "@/content/pl/ui";
import { ProductBadge, ProductStatus } from "@/generated/prisma/enums";
import { fieldProps } from "@/lib/form-field";
import type { AdminCategoryChoice } from "@/lib/types/product-form";
import type { FormSectionProps } from "./product-form-type";

const { publication: content } = productFormContent;

type PublicationSectionProps = FormSectionProps & {
  categories: readonly AdminCategoryChoice[];
  published: boolean;
};

export function PublicationSection({ form, categories, published }: PublicationSectionProps) {
  const statuses = Object.values(ProductStatus).filter(
    // A product customers have seen can be hidden, but it is no draft any more.
    (status) => !(published && status === ProductStatus.DRAFT),
  );
  return (
    <SectionCard title={content.title}>
      <Select label={content.status} {...fieldProps(form, "status")}>
        {statuses.map((status) => (
          <option key={status} value={status}>
            {content.statusOptions[status]}
          </option>
        ))}
      </Select>
      <Select label={content.category} {...fieldProps(form, "categoryId")}>
        <option value="">{content.chooseCategory}</option>
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>
      <Select label={content.badge} hint={content.badgeHint} {...fieldProps(form, "badge")}>
        <option value="">{content.noBadge}</option>
        {Object.values(ProductBadge).map((badge) => (
          <option key={badge} value={badge}>
            {productBadgeLabels[badge]}
          </option>
        ))}
      </Select>
      <Checkbox label={content.featured} {...form.register("featured")} />
    </SectionCard>
  );
}
