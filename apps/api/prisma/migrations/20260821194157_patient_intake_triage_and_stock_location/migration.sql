-- CreateEnum
CREATE TYPE "TriagePriority" AS ENUM ('ROUTINE', 'URGENT', 'EMERGENCY', 'FOLLOW_UP');

-- CreateEnum
CREATE TYPE "DeliveryMode" AS ENUM ('IN_PERSON', 'TELEHEALTH', 'HOME_VISIT');

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "deliveryMode" "DeliveryMode" NOT NULL DEFAULT 'IN_PERSON',
ADD COLUMN     "priority" "TriagePriority" NOT NULL DEFAULT 'ROUTINE';

-- AlterTable
ALTER TABLE "doctors" ADD COLUMN     "consultationFee" DECIMAL(10,2),
ADD COLUMN     "licenceNumber" TEXT,
ADD COLUMN     "room" TEXT;

-- AlterTable
ALTER TABLE "inventory_items" ADD COLUMN     "location" TEXT;

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "allergies" TEXT,
ADD COLUMN     "bloodType" TEXT,
ADD COLUMN     "chronicConditions" TEXT,
ADD COLUMN     "fullNameAr" TEXT,
ADD COLUMN     "nationalId" TEXT;

-- CreateIndex
CREATE INDEX "appointments_providerId_priority_idx" ON "appointments"("providerId", "priority");
