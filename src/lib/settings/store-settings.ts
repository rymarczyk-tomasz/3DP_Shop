import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { purposeHmac } from "@/lib/crypto";
import { db, type DbClient } from "@/lib/db";

// Reading and saving StoreSetting rows. Every key has a Zod schema next to the feature that uses
// it; a missing row and one that cannot be read both mean "not set".

type Tx = Prisma.TransactionClient;

export async function readSetting<S extends z.ZodType>(
  key: string,
  schema: S,
  client: DbClient = db,
): Promise<z.output<S> | null> {
  const row = await client.storeSetting.findUnique({ where: { key } });
  const parsed = schema.safeParse(row?.value);
  return parsed.success ? parsed.data : null;
}

// Null deletes the row, so the shop goes back to "not set".
export async function writeSetting(
  tx: Tx,
  key: string,
  value: Prisma.InputJsonValue | null,
): Promise<void> {
  if (value === null) {
    await tx.storeSetting.deleteMany({ where: { key } });
    return;
  }
  await tx.storeSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

// An order holds the shared lock and a change of the settings the exclusive one, so an order is
// wholly before a change or wholly after it. Taken before any other lock.
export async function lockSettingsForReading(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended('store-settings', 0))`;
}

export async function lockSettingsForChange(tx: Tx): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('store-settings', 0))`;
}

// The state a form was opened with. Made from the values themselves, because one form covers
// several rows. A keyed hash, so it says nothing about them.
export const settingsVersion = (values: unknown): string =>
  purposeHmac("settings-version", JSON.stringify(values));
