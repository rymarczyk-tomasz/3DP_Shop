-- No rows exist yet: no integration has been connected before stage 9.
DELETE FROM "IntegrationToken";

ALTER TABLE "IntegrationToken" DROP COLUMN "authTag",
DROP COLUMN "ciphertext",
DROP COLUMN "expiresAt",
DROP COLUMN "iv",
ADD COLUMN "accessExpiresAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN "lastError" TEXT,
ADD COLUMN "refreshExpiresAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN "sealed" TEXT NOT NULL;
