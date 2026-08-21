-- AlterTable
ALTER TABLE "inventory_categories" ADD COLUMN     "isVaccine" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "inventory_items" ADD COLUMN     "unitPrice" DECIMAL(10,2);
