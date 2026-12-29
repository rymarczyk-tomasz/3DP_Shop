-- CreateTable
CREATE TABLE "NewsletterSubscriber" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailHmac" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "requestedAt" TIMESTAMP(3) NOT NULL,
    "confirmationSentAt" TIMESTAMP(3),
    "confirmationAttempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NewsletterSubscriber_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NewsletterSubscriber_emailHmac_key" ON "NewsletterSubscriber"("emailHmac");

-- CreateIndex
CREATE INDEX "NewsletterSubscriber_confirmedAt_requestedAt_idx" ON "NewsletterSubscriber"("confirmedAt", "requestedAt");
