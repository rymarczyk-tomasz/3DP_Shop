import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";

export const generateMetadata = () => legalDocumentMetadata("PRIVACY");

export default function PrivacyPage() {
  return <LegalPage kind="PRIVACY" />;
}
