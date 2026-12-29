import type { Metadata } from "next";
import { IntegrationsCard } from "@/components/admin/shipping/IntegrationsCard";
import { ShippingForm } from "@/components/admin/shipping/ShippingForm";
import { ButtonLink } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { shippingFormContent } from "@/content/pl/shipping-form";
import { getShippingForm, hasSender } from "@/lib/admin/shipping-settings";
import { requireAdmin } from "@/lib/auth/session";
import { listIntegrations } from "@/lib/integrations/status";

const { title, sender } = shippingFormContent;

export const metadata: Metadata = { title: { absolute: adminContent.metaTitle(title) } };

export default async function AdminShippingPage() {
  await requireAdmin(adminPaths.shipping);
  const [settings, senderReady, integrations] = await Promise.all([
    getShippingForm(),
    hasSender(),
    listIntegrations(),
  ]);
  return (
    <ShippingForm settings={settings}>
      <SectionCard title={sender.title}>
        <p className={senderReady ? "text-muted" : "text-danger"}>
          {senderReady ? sender.ready : sender.missing}
        </p>
        <ButtonLink href={adminPaths.sender} variant="secondary" size="sm">
          {sender.open}
        </ButtonLink>
      </SectionCard>
      <IntegrationsCard integrations={integrations} />
    </ShippingForm>
  );
}
