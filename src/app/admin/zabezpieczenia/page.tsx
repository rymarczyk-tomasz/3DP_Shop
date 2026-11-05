import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TwoFactorSetup } from "@/components/auth/TwoFactorSetup";
import { Card } from "@/components/ui/Card";
import { authContent } from "@/content/pl/auth";
import { requireAdmin } from "@/lib/auth/session";
import { adminSecurityPath } from "@/lib/auth/session-rules";

const { setup: content } = authContent;

export const metadata: Metadata = { title: { absolute: content.metaTitle } };

// The only admin page open before 2FA is on (src/lib/auth/session-rules.ts).
export default async function AdminSecurityPage() {
  const { user } = await requireAdmin(adminSecurityPath);
  if (user.twoFactorEnabled) redirect("/admin");

  return (
    <div className="page-shell py-8">
      <Card className="mx-auto max-w-xl space-y-6">
        <h1 className="font-display text-[32px] uppercase md:text-[40px]">{content.heading}</h1>
        <TwoFactorSetup />
      </Card>
    </div>
  );
}
