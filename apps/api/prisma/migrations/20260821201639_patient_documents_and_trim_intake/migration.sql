-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('INSURANCE_CARD', 'NATIONAL_ID', 'REFERRAL', 'OTHER');

-- CreateTable
CREATE TABLE "patient_documents" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL DEFAULT 'OTHER',
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "patient_documents_storageKey_key" ON "patient_documents"("storageKey");

-- CreateIndex
CREATE INDEX "patient_documents_providerId_idx" ON "patient_documents"("providerId");

-- CreateIndex
CREATE INDEX "patient_documents_patientId_kind_idx" ON "patient_documents"("patientId", "kind");

-- AddForeignKey
ALTER TABLE "patient_documents" ADD CONSTRAINT "patient_documents_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;
