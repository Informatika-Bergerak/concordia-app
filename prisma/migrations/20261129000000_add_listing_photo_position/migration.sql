-- AlterTable
ALTER TABLE "ListingPhoto" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Foto lama (satu per tawaran) tetap di posisi 0 sebagai sampul.

-- DropIndex
DROP INDEX "ListingPhoto_listingId_idx";

-- CreateIndex
CREATE INDEX "ListingPhoto_listingId_position_idx" ON "ListingPhoto"("listingId", "position");
