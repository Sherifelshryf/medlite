-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD');

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "paymentMethod" "PaymentMethod";

-- AlterTable
ALTER TABLE "doctors" DROP COLUMN "room";

-- AlterTable
ALTER TABLE "patient_packages" ADD COLUMN     "paymentMethod" "PaymentMethod";

