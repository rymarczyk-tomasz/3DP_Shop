-- Stage 12b-2: legal texts with versions, and the versions accepted with an order. Additive: older
-- orders keep NULL, and their Consent rows already name the version.
CREATE TYPE "LegalDocumentKind" AS ENUM ('TERMS', 'PRIVACY', 'RETURNS', 'DELIVERY');

CREATE TABLE "LegalDocumentVersion" (
    "id" TEXT NOT NULL,
    "kind" "LegalDocumentKind" NOT NULL,
    "version" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedBy" TEXT NOT NULL,

    CONSTRAINT "LegalDocumentVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LegalDocumentVersion_kind_version_key" ON "LegalDocumentVersion"("kind", "version");
CREATE INDEX "LegalDocumentVersion_kind_publishedAt_idx" ON "LegalDocumentVersion"("kind", "publishedAt");

ALTER TABLE "Order" ADD COLUMN "termsVersion" TEXT,
ADD COLUMN "privacyVersion" TEXT;

-- A published text is what customers accepted, so it never changes.
CREATE FUNCTION "refuse_legal_document_update"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'A published legal document cannot be changed';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "LegalDocumentVersion_immutable"
BEFORE UPDATE ON "LegalDocumentVersion"
FOR EACH ROW EXECUTE FUNCTION "refuse_legal_document_update"();
