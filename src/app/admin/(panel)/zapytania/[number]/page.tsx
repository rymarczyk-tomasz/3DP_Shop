import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InquiryDetails } from "@/components/admin/inquiries/InquiryDetails";
import { BackLink } from "@/components/shop/BackLink";
import { adminContent } from "@/content/pl/admin";
import { adminInquiriesContent as content } from "@/content/pl/admin-inquiries";
import { getAdminInquiry } from "@/lib/admin/inquiries";
import { inquiriesHref, inquiryHref, parseInquiryListFilter } from "@/lib/admin/inquiry-paths";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import { requireAdmin } from "@/lib/auth/session";
import type { SearchParams } from "@/lib/search-params";

type AdminInquiryPageProps = {
  params: Promise<{ number: string }>;
  searchParams: Promise<SearchParams>;
};

// Only the number from the address: metadata runs without its own admin check.
export async function generateMetadata({ params }: AdminInquiryPageProps): Promise<Metadata> {
  const number = parseOrderNumber((await params).number);
  const title = number === null ? content.title : content.number(number);
  return { title: { absolute: adminContent.metaTitle(title) } };
}

export default async function AdminInquiryPage({ params, searchParams }: AdminInquiryPageProps) {
  const number = parseOrderNumber((await params).number);
  const filter = parseInquiryListFilter(await searchParams);
  await requireAdmin(number === null ? inquiriesHref(filter) : inquiryHref(number, filter));
  const inquiry = number === null ? null : await getAdminInquiry(number);
  if (!inquiry) notFound();

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <BackLink href={inquiriesHref(filter)} label={content.details.back} />
      {/* The key starts the forms afresh for another inquiry. */}
      <InquiryDetails key={inquiry.id} inquiry={inquiry} listHref={inquiriesHref(filter)} />
    </div>
  );
}
