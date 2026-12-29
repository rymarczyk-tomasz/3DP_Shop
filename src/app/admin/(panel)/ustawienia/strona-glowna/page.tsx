import type { Metadata } from "next";
import { HomeHeroForm } from "@/components/admin/settings/HomeHeroForm";
import { adminContent, adminPaths } from "@/content/pl/admin";
import { homeHeroFormContent } from "@/content/pl/home-hero-form";
import { getHomeHeroForm } from "@/lib/admin/home-hero";
import { requireAdmin } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { absolute: adminContent.metaTitle(homeHeroFormContent.title) },
};

export default async function AdminHomeHeroPage() {
  await requireAdmin(adminPaths.homeHero);
  return <HomeHeroForm {...await getHomeHeroForm()} />;
}
