import type { ReactNode } from "react";
import { BackLink } from "@/components/shop/BackLink";
import { PageHeading } from "@/components/ui/Heading";
import { adminPaths } from "@/content/pl/admin";
import { settingsFormContent } from "@/content/pl/settings-form";

// A page behind the store settings, with one narrow column.
export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <BackLink href={adminPaths.settings} label={settingsFormContent.back} />
        <PageHeading size="panel">{title}</PageHeading>
      </div>
      <div className="flex max-w-2xl flex-col gap-4">{children}</div>
    </div>
  );
}
