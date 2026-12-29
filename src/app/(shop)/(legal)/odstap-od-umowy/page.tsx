import { OrderLinkForm } from "@/components/order/OrderLinkForm";
import { ContentShell } from "@/components/shop/ContentPage";
import { TextLink } from "@/components/ui/TextLink";
import { accountPaths } from "@/content/pl/account";
import { withdrawalContent as content } from "@/content/pl/withdrawal";
import { withdrawalFormContent } from "@/content/pl/withdrawal-form";
import { legalPageMetadata } from "@/lib/seo/metadata";

export const metadata = legalPageMetadata(content, { noindex: false });

export default function WithdrawalPage() {
  return (
    <ContentShell path={content.path} title={content.title}>
      <p>{content.intro}</p>
      <OrderLinkForm purpose="withdrawal" />
      <p className="text-muted">
        {content.account.text}{" "}
        <TextLink href={accountPaths.orders}>{content.account.link}</TextLink>
      </p>
      <p className="text-muted">
        {content.otherWays}{" "}
        <TextLink href={withdrawalFormContent.path}>{withdrawalFormContent.linkLabel}</TextLink>
      </p>
    </ContentShell>
  );
}
