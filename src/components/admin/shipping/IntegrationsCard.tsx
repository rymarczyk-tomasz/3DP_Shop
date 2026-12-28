"use client";

import { ActionStatus } from "@/components/admin/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { integrationsContent } from "@/content/pl/integrations";
import { connectFurgonetka, testIntegration } from "@/lib/admin/shipping-actions";
import type { IntegrationState, IntegrationStatus } from "@/lib/types/admin-shipping";
import { testableIntegrations } from "@/lib/validation/shipping-form";

const { list: content } = integrationsContent;

const tones = {
  ready: "success",
  missing: "neutral",
  not_connected: "info",
  reconnect: "danger",
  planned: "neutral",
} as const satisfies Record<IntegrationState, string>;

// The integrations and whether they work. Only names of settings come here, never the keys.
export function IntegrationsCard({ integrations }: { integrations: readonly IntegrationStatus[] }) {
  const { message, pending, run, messageRef } = useAdminAction(content.errors);

  function test(integration: (typeof testableIntegrations)[number]) {
    run(
      () => testIntegration({ integration }),
      ({ outcome, unsupported }) =>
        [
          content.result(content.items[integration].name, outcome),
          ...(unsupported.length > 0 ? [content.unsupported(unsupported)] : []),
        ].join(" "),
    );
  }

  function connect() {
    run(
      () => connectFurgonetka({}),
      ({ url }) => {
        window.location.assign(url);
        return content.leaving;
      },
    );
  }

  return (
    <SectionCard title={content.title}>
      <p className="text-sm text-muted">{content.intro}</p>
      <ul aria-busy={pending}>
        {integrations.map(({ id, state, mode, missing, mocked }) => {
          const { name, description } = content.items[id];
          const testable = testableIntegrations.find((candidate) => candidate === id);
          const isSet = state !== "missing" && state !== "planned";
          return (
            <li key={id} className="flex flex-col gap-2 border-t border-border py-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{name}</span>
                <Badge tone={tones[state]}>{content.states[state]}</Badge>
              </div>
              <p className="text-sm text-muted">{description}</p>
              {mode && <p className="text-sm">{content.modes[mode]}</p>}
              {missing.length > 0 && (
                <p className="text-sm wrap-anywhere text-muted">{content.missing(missing)}</p>
              )}
              {isSet && mocked && <p className="text-sm text-muted">{content.mocked}</p>}
              {isSet && (
                <div className="flex flex-wrap gap-2">
                  {testable && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={content.testItem(name)}
                      aria-disabled={pending}
                      onClick={() => test(testable)}
                    >
                      {content.test}
                    </Button>
                  )}
                  {id === "furgonetka" && (
                    <Button
                      variant={state === "ready" ? "secondary" : "primary"}
                      size="sm"
                      aria-disabled={pending}
                      onClick={connect}
                    >
                      {state === "not_connected" ? content.connect : content.reconnect}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ActionStatus message={message} messageRef={messageRef} />
    </SectionCard>
  );
}
