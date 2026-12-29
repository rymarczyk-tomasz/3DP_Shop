import { OrderLinkForm } from "@/components/order/OrderLinkForm";
import { ContentShell } from "@/components/shop/ContentPage";
import { orderLinkContent as content } from "@/content/pl/order-link";
import { legalPageMetadata } from "@/lib/seo/metadata";

export const metadata = legalPageMetadata(content);

export default function FindOrderPage() {
  return (
    <ContentShell path={content.path} title={content.title}>
      <p>{content.intro}</p>
      <OrderLinkForm purpose="order" />
    </ContentShell>
  );
}
