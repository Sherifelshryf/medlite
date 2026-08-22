/*
  Warnings:

  - You are about to drop the column `nationalId` on the `patients` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "referredByDoctorId" UUID;

-- AlterTable
ALTER TABLE "patients" DROP COLUMN "nationalId";

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_referredByDoctorId_fkey" FOREIGN KEY ("referredByDoctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
