import { db, type DbClient } from "@/lib/db";
import { defaultHomeHero, homeHeroKey, homeHeroSchema, type HomeHero } from "./home-hero";
import { readSetting } from "./store-settings";

// The home page reads the cached getHomeHero() (src/lib/catalog/cached.ts).
export async function fetchHomeHero(client: DbClient = db): Promise<HomeHero> {
  return (await readSetting(homeHeroKey, homeHeroSchema, client)) ?? defaultHomeHero;
}
