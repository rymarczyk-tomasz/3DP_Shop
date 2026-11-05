import { MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import { AddPickupPoint } from "@/components/account/AddPickupPoint";
import { AddressDialog } from "@/components/account/AddressDialog";
import { SavedItemActions } from "@/components/account/SavedItemActions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listAddresses, listPickupPoints, savedItemLimit } from "@/lib/account/saved-data";
import { requireUser } from "@/lib/auth/session";
import { formatAddress } from "@/lib/shipping/address";
import { getShippingProvider } from "@/lib/shipping/registry";

const { addresses: content, common } = accountContent;

export const metadata: Metadata = {
  title: { absolute: content.metaTitle },
  robots: { index: false, follow: false },
};

export default async function AccountAddressesPage() {
  const { user } = await requireUser(accountPaths.addresses);
  const [addresses, pickupPoints] = await Promise.all([
    listAddresses(user.id),
    listPickupPoints(user.id),
  ]);
  const map = getShippingProvider().pickupPointMap?.() ?? null;

  return (
    <div className="space-y-5">
      <h1 className="font-display text-[32px] uppercase md:text-5xl">{content.heading}</h1>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[28px] uppercase">{content.addressesHeading}</h2>
          {addresses.length < savedItemLimit && (
            <AddressDialog
              trigger={
                <Button size="sm">
                  <Plus aria-hidden className="size-4" />
                  {content.addAddress}
                </Button>
              }
            />
          )}
        </div>
        {addresses.length === 0 ? (
          <p className="text-muted">{content.addressesEmpty}</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {addresses.map((address) => {
              const line = `${address.street}, ${address.postalCode} ${address.city}`;
              return (
                <li key={address.id} className="space-y-3 rounded-option bg-bg p-4">
                  <div className="space-y-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {address.label ?? address.name}
                      {address.isDefault && <Badge>{common.default}</Badge>}
                    </p>
                    {address.label && <p>{address.name}</p>}
                    <p className="text-muted">{line}</p>
                    {address.phone && <p className="text-muted">{address.phone}</p>}
                  </div>
                  <SavedItemActions
                    kind="address"
                    id={address.id}
                    isDefault={address.isDefault}
                    label={address.label ?? line}
                  >
                    <AddressDialog
                      address={address}
                      trigger={
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`${common.edit}: ${address.label ?? line}`}
                        >
                          {common.edit}
                        </Button>
                      }
                    />
                  </SavedItemActions>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-[28px] uppercase">{content.pickupHeading}</h2>
        {pickupPoints.length === 0 && <p className="text-muted">{content.pickupEmpty}</p>}
        {pickupPoints.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {pickupPoints.map(({ id, point, isDefault }) => (
              <li key={id} className="space-y-3 rounded-option bg-bg p-4">
                <div className="flex gap-3">
                  <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
                  <div className="space-y-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold">
                      {point.name}
                      {isDefault && <Badge>{common.default}</Badge>}
                    </p>
                    <p className="text-muted">{formatAddress(point.address)}</p>
                  </div>
                </div>
                <SavedItemActions kind="pickup" id={id} isDefault={isDefault} label={point.name} />
              </li>
            ))}
          </ul>
        )}
        {pickupPoints.length < savedItemLimit && <AddPickupPoint map={map} />}
      </Card>
    </div>
  );
}
