import type { Metadata } from "next";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { Card } from "@/components/ui/Card";
import { authContent } from "@/content/pl/auth";
import { requireAdmin } from "@/lib/auth/session";

const { admin: content } = authContent;

export const metadata: Metadata = { title: { absolute: content.metaTitle } };

export default async function AdminPage() {
  await requireAdmin("/admin");
  return (
    <div className="page-shell py-8">
      <Card className="mx-auto max-w-2xl space-y-4">
        <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>
        <p className="text-muted">{content.soon}</p>
        <SignOutButton />
      </Card>
    </div>
  );
}
