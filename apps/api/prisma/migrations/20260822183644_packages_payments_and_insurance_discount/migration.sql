-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "discountAmount" DECIMAL(10,2),
ADD COLUMN     "isPaid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "paidById" UUID,
ADD COLUMN     "patientPackageId" UUID;

-- AlterTable
ALTER TABLE "packages" ADD COLUMN     "clinicId" UUID,
ADD COLUMN     "doctorId" UUID,
ADD COLUMN     "sessionCount" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "patient_packages" ADD COLUMN     "amount" DECIMAL(10,2) NOT NULL,
ADD COLUMN     "invoiceCode" TEXT NOT NULL,
ADD COLUMN     "isPaid" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paidAt" TIMESTAMP(3),
ADD COLUMN     "sessionsTotal" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "insuranceDiscount" DECIMAL(5,2);

-- CreateIndex
CREATE UNIQUE INDEX "patient_packages_providerId_invoiceCode_key" ON "patient_packages"("providerId", "invoiceCode");

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patientPackageId_fkey" FOREIGN KEY ("patientPackageId") REFERENCES "patient_packages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "clinics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "packages" ADD CONSTRAINT "packages_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

