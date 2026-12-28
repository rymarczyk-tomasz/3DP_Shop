import { MapPin } from "lucide-react";
import { AddPickupPoint } from "@/components/account/AddPickupPoint";
import { AddressDialog } from "@/components/account/AddressDialog";
import { SavedItemActions } from "@/components/account/SavedItemActions";
import { SavedItemCard, SavedItemList } from "@/components/account/SavedItemCard";
import { PageHeading } from "@/components/ui/Heading";
import { SectionCard } from "@/components/ui/SectionCard";
import { accountContent, accountPaths } from "@/content/pl/account";
import { listAddresses, listPickupPoints, savedItemLimit } from "@/lib/account/saved-data";
import { requireUser } from "@/lib/auth/session";
import { privatePageMetadata } from "@/lib/seo/metadata";
import { formatAddress } from "@/lib/shipping/address";
import { getShippingProvider } from "@/lib/shipping/registry";

const { addresses: content } = accountContent;

export const metadata = privatePageMetadata(content.metaTitle);

export default async function AccountAddressesPage() {
  const { user } = await requireUser(accountPaths.addresses);
  const [addresses, pickupPoints] = await Promise.all([
    listAddresses(user.id),
    listPickupPoints(user.id),
  ]);
  const map = getShippingProvider().pickupPointMap?.() ?? null;

  return (
    <div className="space-y-5">
      <PageHeading>{content.heading}</PageHeading>

      <SectionCard
        title={content.addressesHeading}
        aside={addresses.length < savedItemLimit && <AddressDialog />}
      >
        {addresses.length === 0 ? (
          <p className="text-muted">{content.addressesEmpty}</p>
        ) : (
          <SavedItemList>
            {addresses.map((address) => {
              const line = `${address.street}, ${address.postalCode} ${address.city}`;
              const name = address.label ?? line;
              return (
                <SavedItemCard
                  key={address.id}
                  title={address.label ?? address.name}
                  isDefault={address.isDefault}
                  actions={
                    <SavedItemActions
                      kind="address"
                      id={address.id}
                      isDefault={address.isDefault}
                      label={name}
                    >
                      <AddressDialog edited={{ address, name }} />
                    </SavedItemActions>
                  }
                >
                  {address.label && <p>{address.name}</p>}
                  <p className="text-muted">{line}</p>
                  {address.phone && <p className="text-muted">{address.phone}</p>}
                </SavedItemCard>
              );
            })}
          </SavedItemList>
        )}
      </SectionCard>

      <SectionCard title={content.pickupHeading}>
        {pickupPoints.length === 0 ? (
          <p className="text-muted">{content.pickupEmpty}</p>
        ) : (
          <SavedItemList>
            {pickupPoints.map(({ id, point, isDefault }) => (
              <SavedItemCard
                key={id}
                title={point.name}
                isDefault={isDefault}
                icon={<MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />}
                actions={
                  <SavedItemActions
                    kind="pickup"
                    id={id}
                    isDefault={isDefault}
                    label={point.name}
                  />
                }
              >
                <p className="text-muted">{formatAddress(point.address)}</p>
              </SavedItemCard>
            ))}
          </SavedItemList>
        )}
        {pickupPoints.length < savedItemLimit && <AddPickupPoint map={map} />}
      </SectionCard>
    </div>
  );
}
