import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";

export const generateMetadata = () => legalDocumentMetadata("TERMS");

export default function TermsPage() {
  return <LegalPage kind="TERMS" />;
}
