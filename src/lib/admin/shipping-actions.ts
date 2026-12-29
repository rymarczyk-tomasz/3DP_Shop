"use server";

import { AdminActionError, runAdminAction } from "@/lib/admin/action";
import { recordAudit } from "@/lib/admin/audit";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import { saveSender, saveShippingSettings } from "@/lib/admin/shipping-settings";
import { db } from "@/lib/db";
import { testConnection } from "@/lib/integrations/connection-test";
import { furgonetkaProviderId, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { buildAuthorizeUrl } from "@/lib/integrations/furgonetka/oauth";
import { createOAuthState } from "@/lib/integrations/oauth-state";
import type { AdminActionResult } from "@/lib/types/admin";
import {
  shippingActionRefusals,
  type ConnectionTest,
  type ShippingActionResult,
} from "@/lib/types/admin-shipping";
import {
  connectFurgonetkaSchema,
  testIntegrationSchema,
  updateSenderSchema,
  updateShippingSchema,
} from "@/lib/validation/shipping-form";

const runShippingAction = catalogActionRunner(shippingActionRefusals);

type Saved = ShippingActionResult<{ version: string }>;

export async function updateShippingSettings(input: unknown): Saved {
  return runShippingAction(
    "shipping-settings-update",
    updateShippingSchema,
    input,
    ({ version, shipping }, actor) => saveShippingSettings(version, shipping, actor),
  );
}

export async function updateSender(input: unknown): Saved {
  return runShippingAction(
    "shipping-sender-update",
    updateSenderSchema,
    input,
    ({ version, sender }, actor) => saveSender(version, sender, actor),
  );
}

// Every test is a request to someone else's server.
const integrationLimit = {
  key: "integration",
  rule: { limit: 10, windowMs: 15 * 60 * 1000 },
};

export async function testIntegration(input: unknown): Promise<AdminActionResult<ConnectionTest>> {
  return runAdminAction(
    { name: "integration-test", schema: testIntegrationSchema, limit: integrationLimit },
    input,
    async ({ integration }, actor) => {
      const { outcome, carriers } = await testConnection(integration);
      await recordAudit(db, actor, {
        action: "integration.test",
        entityType: "Integration",
        entityId: integration,
        after: { outcome },
      });
      const unsupported = carriers
        ? await db.shippingMethod.findMany({
            where: { active: true, carrier: { notIn: carriers } },
            orderBy: { sortOrder: "asc" },
            select: { name: true },
          })
        : [];
      return { outcome, unsupported: unsupported.map(({ name }) => name) };
    },
  );
}

// The address at Furgonetka where the owner approves access. The signed state in it lives ten
// minutes; the callback route saves the tokens.
export async function connectFurgonetka(
  input: unknown,
): Promise<AdminActionResult<{ url: string }, "not_configured">> {
  return runAdminAction(
    {
      name: "integration-connect",
      schema: connectFurgonetkaSchema,
      refusals: ["not_configured"] as const,
      limit: integrationLimit,
    },
    input,
    async (_, actor) => {
      const config = readFurgonetkaConfig();
      if (!config) throw new AdminActionError("not_configured");
      await recordAudit(db, actor, {
        action: "integration.connect",
        entityType: "Integration",
        entityId: furgonetkaProviderId,
        after: { sandbox: config.sandbox },
      });
      return { url: buildAuthorizeUrl(config, createOAuthState(furgonetkaProviderId)) };
    },
  );
}
