import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";

export const generateMetadata = () => legalDocumentMetadata("DELIVERY");

export default function DeliveryAndPaymentsPage() {
  return <LegalPage kind="DELIVERY" />;
}
