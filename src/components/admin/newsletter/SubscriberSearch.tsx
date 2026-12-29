"use client";

import type { ReactNode } from "react";
import { ListSearch } from "@/components/admin/ListSearch";
import { DownloadButton } from "@/components/ui/DownloadButton";
import { adminFailures } from "@/content/pl/admin";
import { adminNewsletterContent as content } from "@/content/pl/admin-newsletter";
import { searchSubscribers } from "@/lib/admin/newsletter-actions";
import { SubscribersTable } from "./SubscribersTable";

export function SubscriberSearch({ children }: { children: ReactNode }) {
  return (
    <ListSearch
      texts={content.search}
      search={(phrase) => searchSubscribers({ phrase })}
      renderRows={(subscribers) => <SubscribersTable subscribers={subscribers} />}
      actions={
        <DownloadButton
          url="/api/admin/newsletter/export"
          body={{}}
          errors={adminFailures}
          texts={content.export}
        />
      }
    >
      {children}
    </ListSearch>
  );
}
