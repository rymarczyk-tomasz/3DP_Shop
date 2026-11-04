import type { PickupPointMapConfig } from "@/lib/shipping/types";

type Env = Record<string, string | undefined>;

// Furgonetka's points map (docs/FURGONETKA.md, "Mapa punktów"). The script loads only after the
// customer opens the map, so the visitor's address reaches Furgonetka only then.
export const furgonetkaMapScriptUrl = "https://furgonetka.pl/js/dist/map/map.js";

// The key is public (it works in the browser and Furgonetka limits it to listed domains), but it
// is read at request time, so turning the map on or off needs no new build.
export function readFurgonetkaMapConfig(env: Env = process.env): PickupPointMapConfig | null {
  const apiKey = env.NEXT_PUBLIC_FURGONETKA_MAP_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return { kind: "furgonetka", apiKey, sandbox: env.FURGONETKA_SANDBOX !== "false" };
}
