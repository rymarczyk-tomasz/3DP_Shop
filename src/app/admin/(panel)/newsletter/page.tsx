import type { Metadata } from "next";
import { ListCard, Pagination } from "@/components/admin/ListNavigation";
import { SubscriberSearch } from "@/components/admin/newsletter/SubscriberSearch";
import { SubscribersTable } from "@/components/admin/newsletter/SubscribersTable";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { adminContent } from "@/content/pl/admin";
import { adminNewsletterContent as content } from "@/content/pl/admin-newsletter";
import { listSubscribers } from "@/lib/admin/newsletter";
import { newsletterHref } from "@/lib/admin/newsletter-paths";
import { requireAdmin } from "@/lib/auth/session";
import { parsePage, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(content.title) } };

type AdminNewsletterPageProps = { searchParams: Promise<SearchParams> };

export default async function AdminNewsletterPage({ searchParams }: AdminNewsletterPageProps) {
  const requested = parsePage((await searchParams).strona);
  await requireAdmin(newsletterHref(requested));
  const { subscribers, total, page, totalPages } = await listSubscribers(requested);
  return (
    <div className="flex flex-col gap-5">
      <PageHeading size="panel">{content.title}</PageHeading>
      <Card className="max-w-3xl space-y-2">
        <p>{content.intro}</p>
        <p className="font-semibold">{content.freshFile}</p>
        <p>{content.unsubscribeLink}</p>
      </Card>
      <SubscriberSearch>
        <ListCard>
          {total === 0 ? (
            <p className="text-muted">{content.list.empty}</p>
          ) : (
            <>
              <p className="mb-3 font-semibold">{content.total(total)}</p>
              <SubscribersTable subscribers={subscribers} />
            </>
          )}
          <Pagination
            label={content.pagination}
            page={page}
            totalPages={totalPages}
            hrefOf={newsletterHref}
          />
        </ListCard>
      </SubscriberSearch>
    </div>
  );
}
