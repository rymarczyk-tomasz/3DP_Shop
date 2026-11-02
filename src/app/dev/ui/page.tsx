import { Plus, Search, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { AuthHeader } from "@/components/shop/AuthHeader";
import { CheckoutHeader } from "@/components/shop/CheckoutHeader";
import { ThemeToggle } from "@/components/shop/ThemeToggle";
import { OrderStatusBadge, ProductBadge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";
import { Logo } from "@/components/ui/Logo";
import { RadioCard } from "@/components/ui/RadioCard";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { Tabs } from "@/components/ui/Tabs";
import { Textarea } from "@/components/ui/Textarea";
import { devUiContent as content } from "@/content/pl/dev-ui";
import { orderStatusLabels, productBadgeLabels } from "@/content/pl/ui";
import { isDevUiEnabled } from "@/lib/dev-ui";
import type { OrderStatus, ProductBadgeKind } from "@/lib/types/badges";

export const metadata: Metadata = {
  title: content.metaTitle,
  robots: { index: false, follow: false },
};

const orderStatuses = Object.keys(orderStatusLabels) as OrderStatus[];
const productBadges = Object.keys(productBadgeLabels) as ProductBadgeKind[];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-display text-3xl uppercase">{title}</h2>
      {children}
    </section>
  );
}

export default async function DevUiPage() {
  // Checked per request, so the page is never prerendered as a 404 or as visible.
  await connection();
  if (!isDevUiEnabled()) notFound();

  return (
    <main className="page-shell flex flex-col gap-12 py-8 pb-safe">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl uppercase md:text-5xl">{content.heading}</h1>
          <p className="text-muted">{content.themeHint}</p>
        </div>
        <ThemeToggle />
      </div>

      <Section title={content.sections.buttons}>
        <div className="flex flex-wrap items-center gap-3">
          <Button>{content.buttons.primary}</Button>
          <Button variant="secondary">{content.buttons.secondary}</Button>
          <Button variant="danger">{content.buttons.danger}</Button>
          <Button variant="ghost">{content.buttons.ghost}</Button>
          <Button size="sm">{content.buttons.small}</Button>
          <Button size="lg">{content.buttons.large}</Button>
          <Button disabled>{content.buttons.disabled}</Button>
          <ButtonLink href="/" variant="secondary">
            {content.buttons.link}
          </ButtonLink>
        </div>
      </Section>

      <Section title={content.sections.iconButtons}>
        <div className="flex flex-wrap items-center gap-3">
          <IconButton label={content.iconButtons.add} variant="accent">
            <Plus aria-hidden className="size-5" />
          </IconButton>
          <IconButton label={content.iconButtons.search}>
            <Search aria-hidden className="size-5" />
          </IconButton>
          <IconButton label={content.iconButtons.remove} variant="ghost">
            <Trash2 aria-hidden className="size-5" />
          </IconButton>
        </div>
      </Section>

      <Section title={content.sections.fields}>
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label={content.fields.email}
            type="email"
            autoComplete="email"
            placeholder={content.fields.emailPlaceholder}
            hint={content.fields.emailHint}
          />
          <Input label={content.fields.nip} inputMode="numeric" error={content.fields.nipError} />
          <Textarea
            label={content.fields.message}
            placeholder={content.fields.messagePlaceholder}
          />
          <Select label={content.fields.carrier}>
            {content.fields.carriers.map((carrier) => (
              <option key={carrier}>{carrier}</option>
            ))}
          </Select>
        </div>
      </Section>

      <Section title={content.sections.choices}>
        <div className="flex flex-col items-start">
          <Checkbox label={content.choices.remember} defaultChecked />
          <Checkbox label={content.choices.terms} />
          <Switch label={content.choices.invoice} defaultChecked />
          <Switch label={content.choices.newsletter} />
        </div>
        <fieldset className="grid gap-3 md:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">{content.choices.deliveryLegend}</legend>
          <RadioCard
            name="delivery"
            label={content.choices.locker}
            description={content.choices.lockerDescription}
            defaultChecked
          />
          <RadioCard
            name="delivery"
            label={content.choices.courier}
            description={content.choices.courierDescription}
          />
        </fieldset>
      </Section>

      <Section title={content.sections.badges}>
        <div className="flex flex-wrap gap-2">
          {productBadges.map((kind) => (
            <ProductBadge key={kind} kind={kind} />
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {orderStatuses.map((status) => (
            <OrderStatusBadge key={status} status={status} />
          ))}
        </div>
      </Section>

      <Section title={content.sections.cards}>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h3 className="font-display text-2xl uppercase">{content.cards.title}</h3>
            <p className="text-muted">{content.cards.body}</p>
          </Card>
          <Card hero>
            <h3 className="font-display text-2xl uppercase">{content.cards.heroTitle}</h3>
            <p className="text-muted">{content.cards.heroBody}</p>
          </Card>
        </div>
      </Section>

      <Section title={content.sections.dialogs}>
        <div className="flex flex-wrap gap-3">
          <Dialog
            title={content.dialogs.title}
            description={content.dialogs.description}
            trigger={<Button>{content.dialogs.open}</Button>}
          >
            <p>{content.dialogs.body}</p>
          </Dialog>
          <Dialog
            variant="drawer"
            title={content.dialogs.drawerTitle}
            trigger={<Button variant="secondary">{content.dialogs.openDrawer}</Button>}
          >
            <p>{content.dialogs.body}</p>
          </Dialog>
        </div>
      </Section>

      <Section title={content.sections.tabs}>
        <Tabs
          label={content.tabs.label}
          items={[
            { value: "login", label: content.tabs.login, content: content.tabs.loginBody },
            { value: "register", label: content.tabs.register, content: content.tabs.registerBody },
          ]}
        />
      </Section>

      <Section title={content.sections.brand}>
        <div className="flex flex-wrap items-center gap-6">
          <Logo className="h-16" />
          <Logo className="h-12" />
        </div>
      </Section>

      <Section title={content.sections.headers}>
        <div className="flex flex-col gap-4">
          <div className="overflow-hidden rounded-card bg-surface">
            <CheckoutHeader />
          </div>
          <div className="overflow-hidden rounded-card bg-surface">
            <AuthHeader />
          </div>
        </div>
      </Section>
    </main>
  );
}
