import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";
import { ButtonLink } from "@/components/ui/Button";
import { TextLink } from "@/components/ui/TextLink";
import { orderLinkContent } from "@/content/pl/order-link";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { withdrawalFormContent } from "@/content/pl/withdrawal-form";

export const generateMetadata = () => legalDocumentMetadata("RETURNS");

export default function ReturnsPage() {
  return (
    <LegalPage kind="RETURNS">
      <ButtonLink href={withdrawalContent.path}>{withdrawalContent.linkLabel}</ButtonLink>
      <p>
        <TextLink href={orderLinkContent.path}>{orderLinkContent.linkLabel}</TextLink>
      </p>
      <p>
        <TextLink href={withdrawalFormContent.path}>{withdrawalFormContent.linkLabel}</TextLink>
      </p>
    </LegalPage>
  );
}
