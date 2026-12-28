import {
  CardActions,
  CardCell,
  CardHeading,
  CardRow,
  CardSwitch,
} from "@/components/admin/CardTable";
import { MoveButtons } from "@/components/admin/form/OrderButtons";
import { Button, ButtonLink } from "@/components/ui/Button";
import { TextLink } from "@/components/ui/TextLink";
import { adminCategoriesContent } from "@/content/pl/admin-categories";
import { categoryEditPath } from "@/lib/admin/category-paths";
import { productsHref } from "@/lib/admin/product-paths";
import { categoryPath } from "@/lib/catalog/navigation";
import type { AdminCategoryRow } from "@/lib/types/admin-categories";

const { list } = adminCategoriesContent;

type CategoryRowProps = {
  category: AdminCategoryRow;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onVisibility: (place: "showInNav" | "showOnHome", visible: boolean) => void;
  onDelete: () => void;
};

export function CategoryRow({
  category,
  index,
  count,
  onMove,
  onVisibility,
  onDelete,
}: CategoryRowProps) {
  const { id, slug, name, imageUrl, products, deletedProducts } = category;
  return (
    <CardRow>
      <CardHeading name={name} image={imageUrl ? { url: imageUrl, alt: "" } : null}>
        {categoryPath(slug)}
      </CardHeading>
      <CardCell>
        {products > 0 ? (
          <TextLink
            href={productsHref({ categorySlug: slug })}
            aria-label={list.productsOf(name, products)}
          >
            {list.productCount(products)}
          </TextLink>
        ) : (
          list.productCount(products)
        )}
        {deletedProducts > 0 && (
          <span className="block text-[13px] text-muted">
            {list.deletedProducts(deletedProducts)}
          </span>
        )}
      </CardCell>
      <CardCell className="justify-self-end">
        <span className="flex">
          <MoveButtons
            labels={{ earlier: list.earlier(name), later: list.later(name) }}
            index={index}
            count={count}
            onMove={onMove}
          />
        </span>
      </CardCell>
      <CardCell>
        <CardSwitch
          column={list.showInNav}
          label={list.inNav(name)}
          checked={category.showInNav}
          onChange={(visible) => onVisibility("showInNav", visible)}
        />
      </CardCell>
      <CardCell>
        <CardSwitch
          column={list.showOnHome}
          label={list.onHome(name)}
          checked={category.showOnHome}
          onChange={(visible) => onVisibility("showOnHome", visible)}
        />
      </CardCell>
      <CardActions>
        <ButtonLink
          href={categoryEditPath(id)}
          variant="secondary"
          size="sm"
          aria-label={list.editCategory(name)}
        >
          {list.edit}
        </ButtonLink>
        <Button
          variant="danger"
          size="sm"
          aria-label={list.deleteCategory(name)}
          onClick={onDelete}
        >
          {list.delete}
        </Button>
      </CardActions>
    </CardRow>
  );
}
