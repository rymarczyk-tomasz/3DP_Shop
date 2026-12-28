import { z } from "zod";
import type { LegalDocumentKind } from "@/generated/prisma/enums";
import { AdminActionError } from "@/lib/admin/action";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { checkSettingsVersion } from "@/lib/admin/settings-version";
import { db, type DbClient } from "@/lib/db";
import {
  fillTemplate,
  hasPlaceholder,
  legalKinds,
  legalTemplates,
  nextVersion,
  templateToRichText,
} from "@/lib/legal/documents";
import { templateFacts } from "@/lib/legal/pages";
import { cleanRichText } from "@/lib/rich-text/clean";
import { richTextToPlain } from "@/lib/rich-text/plain";
import {
  lockSettingsForChange,
  readSetting,
  settingsVersion,
  writeSetting,
} from "@/lib/settings/store-settings";
import type { AdminLegalDocument, SettingsActionRefusal } from "@/lib/types/admin-settings";
import type { RichText } from "@/lib/types/rich-text";
import { warsawDayKey } from "@/lib/warsaw-day";

// Editing and publishing the legal texts. A draft is a StoreSetting row, so customers never see
// it; publishing turns it into a new row of LegalDocumentVersion.

const draftKey = (kind: LegalDocumentKind) => `legalDraft.${kind}`;
const draftSchema = z.unknown().transform((value, context): RichText => {
  const text = cleanRichText(value);
  if (text) return text;
  context.addIssue({ code: "custom", message: "Empty document" });
  return z.NEVER;
});

const readDraft = (client: DbClient, kind: LegalDocumentKind) =>
  readSetting(draftKey(kind), draftSchema, client);

const listVersions = (client: DbClient, kind: LegalDocumentKind) =>
  client.legalDocumentVersion.findMany({
    where: { kind },
    orderBy: { publishedAt: "desc" },
    select: { id: true, version: true, publishedAt: true },
  });

async function readDocument(client: DbClient, kind: LegalDocumentKind) {
  return { draft: await readDraft(client, kind), published: await listVersions(client, kind) };
}

// What the version of the form is made from.
const stateOf = ({ draft, published }: Awaited<ReturnType<typeof readDocument>>) => ({
  draft,
  published: published[0]?.id ?? null,
});

export async function getLegalForm(kind: LegalDocumentKind): Promise<AdminLegalDocument> {
  const saved = await db.$transaction((tx) => readDocument(tx, kind), {
    isolationLevel: "RepeatableRead",
  });
  const { draft, published } = saved;
  const latest = published[0] && (await getLegalVersion(kind, published[0].id));
  const content =
    draft ??
    latest?.content ??
    templateToRichText(fillTemplate(legalTemplates[kind].sections, await templateFacts()));
  return {
    kind,
    version: settingsVersion(stateOf(saved)),
    content,
    hasDraft: draft !== null,
    published,
  };
}

export async function getLegalVersion(kind: LegalDocumentKind, id: string) {
  const row = await db.legalDocumentVersion.findFirst({ where: { id, kind } });
  const content = row && cleanRichText(row.content);
  return content ? { version: row.version, publishedAt: row.publishedAt, content } : null;
}

export type LegalSummary = { kind: LegalDocumentKind; version: string | null; hasDraft: boolean };

export function listLegalDocuments(): Promise<LegalSummary[]> {
  return Promise.all(
    legalKinds.map(async (kind) => {
      const { draft, published } = await readDocument(db, kind);
      return { kind, version: published[0]?.version ?? null, hasDraft: draft !== null };
    }),
  );
}

export function saveLegalDraft(
  kind: LegalDocumentKind,
  version: string,
  content: RichText,
  actor: AuditActor,
): Promise<{ changed: false; version: string }> {
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    checkSettingsVersion(stateOf(await readDocument(tx, kind)), version);
    await writeSetting(tx, draftKey(kind), content);
    await recordAudit(tx, actor, {
      action: "legal_document.draft",
      entityType: "LegalDocument",
      entityId: kind,
    });
    return { changed: false, version: settingsVersion(stateOf(await readDocument(tx, kind))) };
  });
}

// An order holds the shared lock, so it accepts either the text before this one or this one.
export function publishLegalDocument(
  kind: LegalDocumentKind,
  version: string,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  const refuse = (code: SettingsActionRefusal) => new AdminActionError(code);
  return db.$transaction(async (tx) => {
    await lockSettingsForChange(tx);
    const saved = await readDocument(tx, kind);
    checkSettingsVersion(stateOf(saved), version);
    const { draft, published } = saved;
    if (!draft) throw refuse("nothing_to_publish");
    if (hasPlaceholder(richTextToPlain(draft))) throw refuse("placeholders_left");

    const now = new Date();
    const label = nextVersion(
      warsawDayKey(now),
      published.map((document) => document.version),
    );
    await tx.legalDocumentVersion.create({
      data: { kind, version: label, content: draft, publishedAt: now, publishedBy: actor.actorId },
    });
    await writeSetting(tx, draftKey(kind), null);
    await recordAudit(tx, actor, {
      action: "legal_document.publish",
      entityType: "LegalDocument",
      entityId: kind,
      before: { version: published[0]?.version ?? null },
      after: { version: label },
    });
    return { changed: true, version: settingsVersion(stateOf(await readDocument(tx, kind))) };
  });
}
