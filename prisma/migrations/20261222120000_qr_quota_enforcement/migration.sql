ALTER TABLE "Subscription" ADD COLUMN "qrUsed" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "QRCode_userId_projectId_key" ON "QRCode"("userId", "projectId");
