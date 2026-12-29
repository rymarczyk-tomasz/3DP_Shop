import { CookieSettingsButton } from "@/components/consent/CookieSettingsButton";
import { LegalPage, legalDocumentMetadata } from "@/components/shop/LegalPage";
import { textLinkStyles } from "@/components/ui/TextLink";
import { readAnalyticsConfig } from "@/lib/analytics/config";

export const generateMetadata = () => legalDocumentMetadata("COOKIES");

export default function CookiesPage() {
  return (
    <LegalPage kind="COOKIES">
      {readAnalyticsConfig() && <CookieSettingsButton className={textLinkStyles()} />}
    </LegalPage>
  );
}
