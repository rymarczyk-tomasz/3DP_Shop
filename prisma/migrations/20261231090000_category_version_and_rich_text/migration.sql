-- Stage 11c: categories in the panel. "updatedAt" is the version a form was opened with, and the
-- change date in the sitemap. "longDescription" stays as the plain text of the formatted one.
ALTER TABLE "Category" ADD COLUMN "longDescriptionRich" JSONB,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
