-- CreateTable
CREATE TABLE "payment_alerts" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "appointmentId" UUID NOT NULL,
    "raisedById" UUID,
    "amount" DECIMAL(10,2) NOT NULL,
    "raisedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clearedAt" TIMESTAMP(3),

    CONSTRAINT "payment_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_alerts_providerId_clearedAt_idx" ON "payment_alerts"("providerId", "clearedAt");

-- CreateIndex
CREATE INDEX "payment_alerts_appointmentId_idx" ON "payment_alerts"("appointmentId");

-- AddForeignKey
ALTER TABLE "payment_alerts" ADD CONSTRAINT "payment_alerts_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_alerts" ADD CONSTRAINT "payment_alerts_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
