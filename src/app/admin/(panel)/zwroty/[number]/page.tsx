import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReturnDetails } from "@/components/admin/returns/ReturnDetails";
import { BackLink } from "@/components/shop/BackLink";
import { adminContent } from "@/content/pl/admin";
import { adminReturnsContent as content } from "@/content/pl/admin-returns";
import { returnsContent } from "@/content/pl/returns";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import { parseReturnListFilter, returnHref, returnsHref } from "@/lib/admin/return-paths";
import { getAdminReturn } from "@/lib/admin/returns";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

type AdminReturnPageProps = {
  params: Promise<{ number: string }>;
  searchParams: Promise<SearchParams>;
};

// Only the number from the address: metadata runs without its own admin check.
export async function generateMetadata({ params }: AdminReturnPageProps): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  const title = number === null ? content.title : returnsContent.number(number);
  return { title: { absolute: adminContent.metaTitle(title) } };
}

export default async function AdminReturnPage({ params, searchParams }: AdminReturnPageProps) {
  const number = parseOrderNumber((await params).number);
  const filter = parseReturnListFilter(await searchParams);
  await requireAdmin(number === null ? returnsHref(filter) : returnHref(number, filter));
  if (number === null) notFound();
  const request = await getAdminReturn(number);
  if (!request) notFound();

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <BackLink href={returnsHref(filter)} label={content.details.back} />
      {/* The key starts the forms afresh for another request. */}
      <ReturnDetails key={request.id} request={request} />
    </div>
  );
}
