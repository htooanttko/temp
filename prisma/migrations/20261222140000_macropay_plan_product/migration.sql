CREATE TABLE "PaymentPlanProduct" (
  "id" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "providerProductId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PaymentPlanProduct_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentPlanProduct_provider_providerProductId_key" ON "PaymentPlanProduct"("provider", "providerProductId");
CREATE UNIQUE INDEX "PaymentPlanProduct_provider_planId_key" ON "PaymentPlanProduct"("provider", "planId");
CREATE INDEX "PaymentPlanProduct_planId_idx" ON "PaymentPlanProduct"("planId");

ALTER TABLE "PaymentPlanProduct" ADD CONSTRAINT "PaymentPlanProduct_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "SubscriptionPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
