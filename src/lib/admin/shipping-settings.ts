import type { Prisma } from "@/generated/prisma/client";
import { ShippingCarrier } from "@/generated/prisma/enums";
import { carrierNames } from "@/content/pl/shipping-form";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { changedFields } from "@/lib/admin/catalog-save";
import { priceText } from "@/lib/admin/form-text";
import { fetchFreeShippingThreshold } from "@/lib/cart/cart-view";
import { db, type DbClient } from "@/lib/db";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import { paymentSwitchesKey } from "@/lib/payments/payment-methods";
import { getPaymentSwitches } from "@/lib/payments/payment-methods-store";
import { getPaymentProvider } from "@/lib/payments/registry";
import {
  lockSettingsForChange,
  readSetting,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import { getShippingProvider } from "@/lib/shipping/registry";
import {
  dispatchTimeKey,
  dispatchTimeSchema,
  freeShippingThresholdKey,
  shippingDispatchKey,
  shippingDispatchSchema,
  shippingSenderKey,
  shippingSenderSchema,
  type ShippingDispatch,
  type ShippingSender,
} from "@/lib/shipping/settings";
import type {
  AdminSenderForm,
  AdminShippingForm,
  ShippingActionRefusal,
} from "@/lib/types/admin-shipping";
import type { SenderFormData, ShippingFormData } from "@/lib/validation/shipping-form";

// Reading and saving the forms of /admin/wysylka.

export function checkSettingsVersion(current: unknown, version: string): void {
  if (settingsVersion(current) !== version) {
    throw new AdminActionError<ShippingActionRefusal>("settings_changed");
  }
}

const methodSelect = {
  carrier: true,
  name: true,
  description: true,
  priceGross: true,
  vatRate: true,
  active: true,
  sortOrder: true,
} satisfies Prisma.ShippingMethodSelect;

async function readShipping(client: DbClient) {
  return {
    methods: await client.shippingMethod.findMany({
      orderBy: [{ sortOrder: "asc" }, { carrier: "asc" }],
      select: methodSelect,
    }),
    freeShippingThresholdGross: await fetchFreeShippingThreshold(client),
    dispatchTime: await readSetting(dispatchTimeKey, dispatchTimeSchema, client),
    payments: await getPaymentSwitches(client),
  };
}

function operatorMethods() {
  try {
    return [...getPaymentProvider().supportedMethods];
  } catch {
    // Not configured: the list of integrations on the same page says so.
    return [];
  }
}

// The carriers of the broker's account, or null when it does not answer: a broken connection is not
// a missing contract, and the list of integrations says so.
async function brokerCarriers(): Promise<ShippingCarrier[] | null> {
  try {
    return (await getShippingProvider().listMethods()).map(({ carrier }) => carrier);
  } catch {
    return null;
  }
}

export async function getShippingForm(): Promise<AdminShippingForm> {
  // One snapshot, so the version belongs to the values on the screen.
  const saved = await db.$transaction((tx) => readShipping(tx), {
    isolationLevel: "RepeatableRead",
  });
  // A carrier without a row was never set up: it is offered at the end, switched off.
  const missing = Object.values(ShippingCarrier).filter(
    (carrier) => !saved.methods.some((method) => method.carrier === carrier),
  );
  return {
    version: settingsVersion(saved),
    values: {
      methods: [
        ...saved.methods.map(({ carrier, name, description, priceGross, vatRate, active }) => ({
          carrier,
          name,
          description: description ?? "",
          price: priceText(priceGross),
          vatRate: String(vatRate),
          active,
        })),
        ...missing.map((carrier) => ({
          carrier,
          name: carrierNames[carrier],
          description: "",
          price: "",
          vatRate: "23",
          active: false,
        })),
      ],
      freeShippingThreshold:
        saved.freeShippingThresholdGross === null
          ? ""
          : priceText(saved.freeShippingThresholdGross),
      dispatchTime: saved.dispatchTime ?? "",
      payments: saved.payments,
    },
    brokerCarriers: await brokerCarriers(),
    operatorMethods: operatorMethods(),
    hasBankAccount: (await getBankTransferDetails()) !== null,
  };
}

export function saveShippingSettings(
  version: string,
  data: ShippingFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await readShipping(tx);
    checkSettingsVersion(before, version);

    for (const [sortOrder, { carrier, priceGross, ...method }] of data.methods.entries()) {
      if (priceGross === null) {
        await tx.shippingMethod.deleteMany({ where: { carrier } });
        continue;
      }
      const columns = { ...method, priceGross, sortOrder };
      await tx.shippingMethod.upsert({
        where: { carrier },
        update: columns,
        create: { carrier, ...columns },
      });
    }
    await writeSetting(tx, freeShippingThresholdKey, data.freeShippingThreshold);
    await writeSetting(tx, dispatchTimeKey, data.dispatchTime);
    await writeSetting(tx, paymentSwitchesKey, data.payments);

    const after = await readShipping(tx);
    await recordAudit(tx, actor, {
      action: "shipping_settings.update",
      entityType: "StoreSetting",
      entityId: "shipping",
      before,
      after,
    });
    return { changed: true, version: settingsVersion(after) };
  });
}

async function readSender(client: DbClient) {
  return {
    sender: await readSetting(shippingSenderKey, shippingSenderSchema, client),
    dispatch: await readSetting(shippingDispatchKey, shippingDispatchSchema, client),
  };
}

export async function hasSender(): Promise<boolean> {
  const { sender, dispatch } = await readSender(db);
  return sender !== null && dispatch !== null;
}

export async function getSenderForm(): Promise<AdminSenderForm> {
  const saved = await db.$transaction((tx) => readSender(tx), {
    isolationLevel: "RepeatableRead",
  });
  const { sender, dispatch } = saved;
  return {
    version: settingsVersion(saved),
    values: {
      company: sender?.company ?? "",
      name: sender?.name ?? "",
      address: {
        street: sender?.street ?? "",
        postalCode: sender?.postalCode ?? "",
        city: sender?.city ?? "",
      },
      phone: sender?.phone ?? "",
      email: sender?.email ?? "",
      lockerDispatch: dispatch?.lockerDispatch ?? "drop_off",
      lockerDropOffPointId: dispatch?.lockerDropOffPointId ?? "",
      labelPageFormat: dispatch?.labelPageFormat ?? "a6",
    },
  };
}

// Asked before the transaction. When the broker does not answer, the code is taken as it is.
async function checkDropOffPoint(pointId: string | null): Promise<void> {
  if (pointId === null) return;
  const { dispatch } = await readSender(db);
  if (dispatch?.lockerDropOffPointId === pointId) return;
  let found: boolean;
  try {
    const carrier = ShippingCarrier.INPOST_LOCKER;
    found = (await getShippingProvider().getPickupPoint({ carrier, pointId })) !== null;
  } catch {
    return;
  }
  if (!found) throw new AdminActionError<ShippingActionRefusal>("point_not_found");
}

export async function saveSender(
  version: string,
  data: SenderFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  const { address, lockerDispatch, labelPageFormat, company, name, phone, email } = data;
  const sender: ShippingSender = { company, name, ...address, phone, email };
  const dispatch: ShippingDispatch = {
    lockerDispatch,
    lockerDropOffPointId: data.lockerDropOffPointId,
    courierPickup: "panel",
    labelPageFormat,
  };
  await checkDropOffPoint(dispatch.lockerDropOffPointId);

  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const before = await readSender(tx);
    checkSettingsVersion(before, version);
    await writeSetting(tx, shippingSenderKey, sender);
    await writeSetting(tx, shippingDispatchKey, dispatch);
    const after = await readSender(tx);
    // Personal data, so the log only names what changed.
    const senderFields = Object.keys(sender) as (keyof ShippingSender)[];
    await recordAudit(tx, actor, {
      action: "shipping_sender.update",
      entityType: "StoreSetting",
      entityId: shippingSenderKey,
      before: { dispatch: before.dispatch },
      after: {
        dispatch: after.dispatch,
        changedFields: before.sender
          ? changedFields(senderFields, before.sender, sender)
          : senderFields,
      },
    });
    return { changed: true, version: settingsVersion(after) };
  });
}
