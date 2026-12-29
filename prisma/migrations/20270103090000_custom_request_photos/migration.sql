-- Stage 12c: questions about custom orders, with private photos. Only additions.
ALTER TABLE "CustomRequest" ADD COLUMN "number" SERIAL NOT NULL,
ADD COLUMN "emailHmac" TEXT,
ADD COLUMN "orderId" TEXT,
ADD COLUMN "repliedAt" TIMESTAMP(3),
ADD COLUMN "noticeSentAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "CustomRequest_number_key" ON "CustomRequest"("number");
CREATE INDEX "CustomRequest_emailHmac_idx" ON "CustomRequest"("emailHmac");
CREATE INDEX "CustomRequest_orderId_idx" ON "CustomRequest"("orderId");

ALTER TABLE "CustomRequest" ADD CONSTRAINT "CustomRequest_orderId_fkey"
FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "RequestAttachment" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "requestId" TEXT,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestAttachment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RequestAttachment_key_key" ON "RequestAttachment"("key");
CREATE INDEX "RequestAttachment_requestId_idx" ON "RequestAttachment"("requestId");

ALTER TABLE "RequestAttachment" ADD CONSTRAINT "RequestAttachment_requestId_fkey"
FOREIGN KEY ("requestId") REFERENCES "CustomRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
