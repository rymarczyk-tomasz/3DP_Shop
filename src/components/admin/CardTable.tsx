import type { ComponentProps, ReactNode } from "react";
import { BodyRow, HeadCell, TableHead } from "@/components/admin/Table";
import { CoverImage } from "@/components/ui/CoverImage";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

// A list whose items are changed in place: a table from xl, below it a card per item. The roles
// keep it a table for screen readers in both layouts.

type CardTableProps = {
  caption: string;
  columns: readonly string[];
  // One change at a time. Not `disabled`, which would take the focus off the pressed control.
  pending: boolean;
  children: ReactNode;
};

// The last column holds the buttons.
export function CardTable({ caption, columns, pending, children }: CardTableProps) {
  return (
    <table role="table" className="block w-full xl:table">
      <caption className="sr-only">{caption}</caption>
      <TableHead role="rowgroup" className="hidden xl:table-header-group">
        {columns.map((column, index) => (
          <HeadCell
            key={column}
            className={index === columns.length - 1 ? "text-right" : undefined}
          >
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
