import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";
import { TextLink } from "@/components/ui/TextLink";
import { withdrawalFormContent } from "@/content/pl/withdrawal-form";

export const generateMetadata = () => legalDocumentMetadata("RETURNS");

export default function ReturnsPage() {
  return (
    <LegalPage kind="RETURNS">
      <TextLink href={withdrawalFormContent.path}>{withdrawalFormContent.linkLabel}</TextLink>
    </LegalPage>
  );
}
