import type { ComponentProps, ReactNode } from "react";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { Button, ButtonLink } from "@/components/ui/Button";
import { CoverImage } from "@/components/ui/CoverImage";
import { Switch } from "@/components/ui/Switch";
import { adminContent } from "@/content/pl/admin";
import { cn } from "@/lib/cn";

const { rowActions } = adminContent;

// A list with much to show about each item, often changed in place: a table from xl, below it a
// card per item. The roles keep it a table for screen readers in both layouts.

type CardTableProps = {
  caption: string;
  columns: readonly string[];
  // What is on the right of a wide table: the buttons in the last column, or a number in every
  // column but the first.
  align?: "actions" | "numbers";
  // One change at a time. Not `disabled`, which would take the focus off the pressed control.
  pending?: boolean;
  // The rows under the list, for example its totals.
  footer?: ReactNode;
  children: ReactNode;
};

export function CardTable({
  caption,
  columns,
  align = "actions",
  pending = false,
  footer,
  children,
}: CardTableProps) {
  const firstOnTheRight = align === "numbers" ? 1 : columns.length - 1;
  return (
    <table role="table" className="block w-full xl:table">
      <caption className="sr-only">{caption}</caption>
      <TableHead role="rowgroup" className="hidden xl:table-header-group">
        {columns.map((column, index) => (
          <HeadCell key={column} className={index >= firstOnTheRight ? "text-right" : undefined}>
            {column}
          </HeadCell>
        ))}
      </TableHead>
      <tbody
        role="rowgroup"
        aria-busy={pending}
        className={cn("block xl:table-row-group", pending && "pointer-events-none opacity-60")}
      >
        {children}
      </tbody>
      {footer && (
        <tfoot
          role="rowgroup"
          className="block border-t-2 border-border font-bold xl:table-footer-group"
        >
          {footer}
        </tfoot>
      )}
    </table>
  );
}

export function CardRow({ children }: { children: ReactNode }) {
  return (
    <BodyRow
      role="row"
      className="grid grid-cols-2 items-center gap-x-3 gap-y-2 py-4 xl:table-row xl:py-0"
    >
      {children}
    </BodyRow>
  );
}

const cellStyles = (className?: string) => cn("xl:px-3 xl:py-2.5", className);

export function CardCell({ className, ...props }: ComponentProps<"td">) {
  return <td role="cell" className={cellStyles(className)} {...props} />;
}

// A number of the row. A card has no headings of columns, so there the number brings its own.
export function CardNumber({ column, children }: { column: string; children: ReactNode }) {
  return (
    <CardCell className="xl:text-right xl:whitespace-nowrap">
      <span className="block text-[13px] font-normal text-muted xl:hidden">{column}</span>
      {children}
    </CardCell>
  );
}

type CardHeadingProps = {
  name: string;
  // Null shows the placeholder; without it there is no photo at all.
  image?: ComponentProps<typeof CoverImage>["image"];
  // The small line under the name.
  children?: ReactNode;
};

// What the row is about: the name, and a small photo when the item has one.
export function CardHeading({ name, image, children }: CardHeadingProps) {
  return (
    <th
      role="rowheader"
      scope="row"
      className={cellStyles("col-span-2 min-w-0 text-left font-normal")}
    >
      <span className="flex items-center gap-3">
        {image !== undefined && (
          <span className="relative size-12 shrink-0 overflow-hidden rounded-media bg-surface-2">
            <CoverImage image={image} sizes="48px" />
          </span>
        )}
        <span className="min-w-0 wrap-anywhere">
          <span className="block font-semibold">{name}</span>
          {children && <span className="block text-[13px] text-muted">{children}</span>}
        </span>
      </span>
    </th>
  );
}

type CardSwitchProps = {
  // The heading of the column; a card shows it next to the switch.
  column: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export function CardSwitch({ column, label, checked, onChange }: CardSwitchProps) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      label={<span className="text-[13px] xl:sr-only">{column}</span>}
    />
  );
}

export function CardActions({ children }: { children: ReactNode }) {
  return (
    <CardCell className="col-span-2 xl:text-right">
      <span className="flex flex-wrap gap-2 xl:flex-nowrap xl:justify-end">{children}</span>
    </CardCell>
  );
}

type CardEditActionsProps = { name: string; editHref: string; onDelete: () => void };

// Editing on a page of its own and deletion, for a row that has nothing more.
export function CardEditActions({ name, editHref, onDelete }: CardEditActionsProps) {
  return (
    <CardActions>
      <ButtonLink
        href={editHref}
        variant="secondary"
        size="sm"
        aria-label={rowActions.editItem(name)}
      >
        {rowActions.edit}
      </ButtonLink>
      <Button
        variant="danger"
        size="sm"
        aria-label={rowActions.deleteItem(name)}
        onClick={onDelete}
      >
        {rowActions.delete}
      </Button>
    </CardActions>
  );
}
