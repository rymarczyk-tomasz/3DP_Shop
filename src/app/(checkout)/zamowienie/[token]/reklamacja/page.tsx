import type { Metadata } from "next";
import { GuestReturnPage } from "@/components/returns/GuestReturnPage";
import { returnsContent } from "@/content/pl/returns";
import { privatePageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = {
  ...privatePageMetadata(returnsContent.orderPage.complaintMetaTitle),
  // The token is in the address.
  referrer: "no-referrer",
};

export default async function OrderComplaintPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <GuestReturnPage token={(await params).token} type="COMPLAINT" />;
}
