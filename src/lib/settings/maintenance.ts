import { z } from "zod";
import { db, type DbClient } from "@/lib/db";
import { readSetting } from "./store-settings";

// The maintenance mode of /admin/ustawienia/tryb-serwisowy. It closes the shop like SHOP_CLOSED_KEY
// (src/lib/shop-closed.ts), without anybody touching the server.

export const maintenanceKey = "maintenance";

export const maintenanceSchema = z.object({
  // The shop is closed exactly while there is a key. Made anew at every closing, so the preview
  // links of the last time are over.
  previewKey: z.string().min(32).nullable(),
  // Instead of the text of src/content/pl/closed-shop.ts. Kept while the shop is open.
  message: z.string().min(1).nullable(),
});

export type Maintenance = z.infer<typeof maintenanceSchema>;

export async function fetchMaintenance(client: DbClient = db): Promise<Maintenance> {
  return (
    (await readSetting(maintenanceKey, maintenanceSchema, client)) ?? {
      previewKey: null,
      message: null,
    }
  );
}
