import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";

export const generateMetadata = () => legalDocumentMetadata("RETURNS");

export default function ReturnsPage() {
  return <LegalPage kind="RETURNS" />;
}
