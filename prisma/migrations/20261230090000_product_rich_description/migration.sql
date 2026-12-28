-- Stage 11b-2: the formatted description. "description" stays as its plain text, which the search,
-- the metadata and JSON-LD use. Older products have only that.
ALTER TABLE "Product" ADD COLUMN "descriptionRich" JSONB;
