import { beforeAll } from "vitest";
import { db } from "@/lib/db";
import { bankTransferDetailsKey } from "@/lib/payments/bank-transfer";
import { bankTransferDetails as value } from "../../prisma/seed-data";

// The checkout offers a bank transfer only with an account number, and most suites order that way.
// A suite that changes the account puts it back.
beforeAll(async () => {
  const key = bankTransferDetailsKey;
  await db.storeSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
});
