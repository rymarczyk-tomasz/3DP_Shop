-- Stage 14b: the guide. Additive; an article saved before it stays unpublished.
ALTER TABLE "Article" ADD COLUMN "bodyRich" JSONB,
ADD COLUMN "published" BOOLEAN NOT NULL DEFAULT false;

DROP INDEX "Article_publishedAt_idx";
CREATE INDEX "Article_published_publishedAt_idx" ON "Article"("published", "publishedAt");
