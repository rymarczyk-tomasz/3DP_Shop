import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { accountContent } from "@/content/pl/account";

type SavedItemCardProps = {
  title: string;
  isDefault: boolean;
  icon?: ReactNode;
  // Its buttons (SavedItemActions).
  actions: ReactNode;
  // The lines under the title.
  children: ReactNode;
};

export function SavedItemList({ children }: { children: ReactNode }) {
  return <ul className="grid gap-3 md:grid-cols-2">{children}</ul>;
}

// One saved address, pickup point or company.
export function SavedItemCard({ title, isDefault, icon, actions, children }: SavedItemCardProps) {
  const details = (
    <div className="space-y-1">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {title}
        {isDefault && <Badge>{accountContent.common.default}</Badge>}
      </p>
      {children}
    </div>
  );
  return (
    <li className="space-y-3 rounded-option bg-bg p-4">
      {icon ? (
        <div className="flex gap-3">
          {icon}
          {details}
        </div>
      ) : (
        details
      )}
      {actions}
    </li>
  );
}
