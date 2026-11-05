import type { Prisma } from "@/generated/prisma/client";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import type { PickupPoint } from "@/lib/shipping/types";
import type { AddressData, CompanyData } from "@/lib/validation/account";

// Saved addresses, pickup points and company profiles. Every query is scoped to the user id
// from the session, so an id from the browser never reaches another customer's row
// (docs/SECURITY.md, section 3).

export const savedItemLimit = 10;

type Tx = Prisma.TransactionClient;

export type SavedDataError = "not_found" | "limit_reached" | "duplicate";

export class SavedDataRejection extends Error {
  constructor(readonly code: SavedDataError) {
    super(code);
    this.name = "SavedDataRejection";
  }
}

export type SavedAddress = {
  id: string;
  label: string | null;
  name: string;
  phone: string | null;
  street: string;
  postalCode: string;
  city: string;
  isDefault: boolean;
};

export type SavedPickup = {
  id: string;
  carrier: ShippingCarrier;
  point: PickupPoint;
  isDefault: boolean;
};

export type SavedCompany = {
  id: string;
  nip: string;
  companyName: string;
  street: string;
  postalCode: string;
  city: string;
  isDefault: boolean;
};

const addressSelect = {
  id: true,
  label: true,
  name: true,
  phone: true,
  street: true,
  postalCode: true,
  city: true,
  isDefault: true,
} as const;

const companySelect = {
  id: true,
  nip: true,
  companyName: true,
  street: true,
  postalCode: true,
  city: true,
  isDefault: true,
} as const;

// Default first, then the newest.
const listOrder = [{ isDefault: "desc" as const }, { createdAt: "desc" as const }];

export async function listAddresses(userId: string, client: Tx = db): Promise<SavedAddress[]> {
  return client.address.findMany({ where: { userId }, orderBy: listOrder, select: addressSelect });
}

export async function listCompanies(userId: string, client: Tx = db): Promise<SavedCompany[]> {
  return client.companyProfile.findMany({
    where: { userId },
    orderBy: listOrder,
    select: companySelect,
  });
}

function isPickupPoint(value: unknown): value is PickupPoint {
  if (!value || typeof value !== "object") return false;
  const point = value as Partial<PickupPoint>;
  return (
    typeof point.id === "string" &&
    typeof point.name === "string" &&
    typeof point.address?.street === "string" &&
    typeof point.address.postalCode === "string" &&
    typeof point.address.city === "string"
  );
}

export async function listPickupPoints(userId: string, client: Tx = db): Promise<SavedPickup[]> {
  const rows = await client.savedPickupPoint.findMany({
    where: { userId },
    orderBy: listOrder,
    select: { id: true, carrier: true, point: true, isDefault: true },
  });
  return rows.flatMap((row) =>
    isPickupPoint(row.point)
      ? [{ id: row.id, carrier: row.carrier, point: row.point, isDefault: row.isDefault }]
      : [],
  );
}

// The few models share the same default handling.
type Kind = "address" | "pickup" | "company";

async function countOf(tx: Tx, kind: Kind, userId: string): Promise<number> {
  if (kind === "address") return tx.address.count({ where: { userId } });
  if (kind === "pickup") return tx.savedPickupPoint.count({ where: { userId } });
  return tx.companyProfile.count({ where: { userId } });
}

async function clearDefault(tx: Tx, kind: Kind, userId: string, exceptId?: string) {
  const where = { userId, isDefault: true, ...(exceptId ? { id: { not: exceptId } } : {}) };
  if (kind === "address") await tx.address.updateMany({ where, data: { isDefault: false } });
  else if (kind === "pickup") {
    await tx.savedPickupPoint.updateMany({ where, data: { isDefault: false } });
  } else await tx.companyProfile.updateMany({ where, data: { isDefault: false } });
}

// After a removal the newest remaining row becomes the default, so there is always one.
async function ensureDefault(tx: Tx, kind: Kind, userId: string) {
  const where = { userId };
  const select = { id: true, isDefault: true };
  const orderBy = { createdAt: "desc" as const };
  const rows =
    kind === "address"
      ? await tx.address.findMany({ where, select, orderBy })
      : kind === "pickup"
        ? await tx.savedPickupPoint.findMany({ where, select, orderBy })
        : await tx.companyProfile.findMany({ where, select, orderBy });
  const newest = rows[0];
  if (!newest || rows.some((row) => row.isDefault)) return;
  const data = { isDefault: true };
  if (kind === "address") await tx.address.update({ where: { id: newest.id }, data });
  else if (kind === "pickup") await tx.savedPickupPoint.update({ where: { id: newest.id }, data });
  else await tx.companyProfile.update({ where: { id: newest.id }, data });
}

// Serialises writes of one customer, so two tabs cannot pass the limit or leave two defaults.
async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM "user" WHERE "id" = ${userId} FOR UPDATE`;
}

async function checkLimit(tx: Tx, kind: Kind, userId: string) {
  if ((await countOf(tx, kind, userId)) >= savedItemLimit) {
    throw new SavedDataRejection("limit_reached");
  }
}

function addressColumns(data: AddressData) {
  return {
    label: data.label,
    name: data.name,
    phone: data.phone,
    street: data.address.street,
    postalCode: data.address.postalCode,
    city: data.address.city,
  };
}

function companyColumns(data: CompanyData) {
  return {
    nip: data.nip,
    companyName: data.companyName,
    street: data.address.street,
    postalCode: data.address.postalCode,
    city: data.address.city,
  };
}

// ---- Addresses ----

// Inside the caller's transaction (the checkout saves an address with the order).
export async function insertAddress(tx: Tx, userId: string, data: AddressData): Promise<string> {
  await lockUser(tx, userId);
  await checkLimit(tx, "address", userId);
  const isDefault = data.isDefault || (await countOf(tx, "address", userId)) === 0;
  const { id } = await tx.address.create({
    data: { userId, ...addressColumns(data), isDefault },
    select: { id: true },
  });
  if (isDefault) await clearDefault(tx, "address", userId, id);
  return id;
}

// The checkout's "Zapisz adres": an identical saved address is not stored twice.
export async function saveAddressIfNew(tx: Tx, userId: string, data: AddressData) {
  const existing = await tx.address.findFirst({
    where: { userId, ...addressColumns(data), label: undefined, phone: undefined },
    select: { id: true },
  });
  if (existing) return;
  if ((await countOf(tx, "address", userId)) >= savedItemLimit) return;
  await insertAddress(tx, userId, data);
}

export async function createAddress(userId: string, data: AddressData): Promise<string> {
  return db.$transaction((tx) => insertAddress(tx, userId, data));
}

export async function updateAddress(userId: string, id: string, data: AddressData) {
  await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const { count } = await tx.address.updateMany({
      where: { id, userId },
      data: { ...addressColumns(data), ...(data.isDefault ? { isDefault: true } : {}) },
    });
    if (count === 0) throw new SavedDataRejection("not_found");
    if (data.isDefault) await clearDefault(tx, "address", userId, id);
  });
}

// ---- Pickup points ----

export async function insertPickupPoint(
  tx: Tx,
  userId: string,
  { carrier, provider, point }: { carrier: ShippingCarrier; provider: string; point: PickupPoint },
) {
  await lockUser(tx, userId);
  const existing = await tx.savedPickupPoint.findUnique({
    where: { userId_carrier_pointId: { userId, carrier, pointId: point.id } },
    select: { id: true },
  });
  if (existing) throw new SavedDataRejection("duplicate");
  await checkLimit(tx, "pickup", userId);
  const isDefault = (await countOf(tx, "pickup", userId)) === 0;
  await tx.savedPickupPoint.create({
    data: { userId, carrier, provider, pointId: point.id, point, isDefault },
  });
}

export async function savePickupPoint(
  userId: string,
  input: { carrier: ShippingCarrier; provider: string; point: PickupPoint },
) {
  await db.$transaction((tx) => insertPickupPoint(tx, userId, input));
}

// The checkout's "Zapisz paczkomat": silently skips a known point or a full list.
export async function savePickupPointIfNew(
  tx: Tx,
  userId: string,
  input: { carrier: ShippingCarrier; provider: string; point: PickupPoint },
) {
  try {
    await insertPickupPoint(tx, userId, input);
  } catch (error) {
    if (!(error instanceof SavedDataRejection)) throw error;
  }
}

// ---- Companies ----

export async function insertCompany(tx: Tx, userId: string, data: CompanyData): Promise<string> {
  await lockUser(tx, userId);
  const existing = await tx.companyProfile.findUnique({
    where: { userId_nip: { userId, nip: data.nip } },
    select: { id: true },
  });
  if (existing) throw new SavedDataRejection("duplicate");
  await checkLimit(tx, "company", userId);
  const isDefault = data.isDefault || (await countOf(tx, "company", userId)) === 0;
  const { id } = await tx.companyProfile.create({
    data: { userId, ...companyColumns(data), isDefault },
    select: { id: true },
  });
  if (isDefault) await clearDefault(tx, "company", userId, id);
  return id;
}

export async function createCompany(userId: string, data: CompanyData): Promise<string> {
  return db.$transaction((tx) => insertCompany(tx, userId, data));
}

// The checkout's "Zapisz dane firmy": a known NIP gets the newer name and address.
export async function saveCompanyFromCheckout(tx: Tx, userId: string, data: CompanyData) {
  const { count } = await tx.companyProfile.updateMany({
    where: { userId, nip: data.nip },
    data: companyColumns(data),
  });
  if (count > 0) return;
  if ((await countOf(tx, "company", userId)) >= savedItemLimit) return;
  await insertCompany(tx, userId, data);
}

export async function updateCompany(userId: string, id: string, data: CompanyData) {
  await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const clash = await tx.companyProfile.findFirst({
      where: { userId, nip: data.nip, id: { not: id } },
      select: { id: true },
    });
    if (clash) throw new SavedDataRejection("duplicate");
    const { count } = await tx.companyProfile.updateMany({
      where: { id, userId },
      data: { ...companyColumns(data), ...(data.isDefault ? { isDefault: true } : {}) },
    });
    if (count === 0) throw new SavedDataRejection("not_found");
    if (data.isDefault) await clearDefault(tx, "company", userId, id);
  });
}

// ---- Shared ----

export async function removeSaved(kind: Kind, userId: string, id: string) {
  await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const where = { id, userId };
    const { count } =
      kind === "address"
        ? await tx.address.deleteMany({ where })
        : kind === "pickup"
          ? await tx.savedPickupPoint.deleteMany({ where })
          : await tx.companyProfile.deleteMany({ where });
    if (count === 0) throw new SavedDataRejection("not_found");
    await ensureDefault(tx, kind, userId);
  });
}

export async function makeDefault(kind: Kind, userId: string, id: string) {
  await db.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const where = { id, userId };
    const data = { isDefault: true };
    const { count } =
      kind === "address"
        ? await tx.address.updateMany({ where, data })
        : kind === "pickup"
          ? await tx.savedPickupPoint.updateMany({ where, data })
          : await tx.companyProfile.updateMany({ where, data });
    if (count === 0) throw new SavedDataRejection("not_found");
    await clearDefault(tx, kind, userId, id);
  });
}

export type SavedKind = Kind;
