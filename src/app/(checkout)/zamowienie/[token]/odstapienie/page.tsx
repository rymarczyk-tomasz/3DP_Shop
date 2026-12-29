import type { Metadata } from "next";
import { GuestReturnPage } from "@/components/returns/GuestReturnPage";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { privatePageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = {
  ...privatePageMetadata(withdrawalContent.orderPage.metaTitle),
  // The token is in the address.
  referrer: "no-referrer",
};

export default async function WithdrawFromOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return <GuestReturnPage token={(await params).token} type="WITHDRAWAL" />;
}
