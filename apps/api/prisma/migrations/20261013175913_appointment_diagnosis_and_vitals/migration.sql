-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "bpDiastolic" INTEGER,
ADD COLUMN     "bpSystolic" INTEGER,
ADD COLUMN     "diagnosis" TEXT,
ADD COLUMN     "heightCm" DECIMAL(5,1),
ADD COLUMN     "weightKg" DECIMAL(5,1);
