-- Penanda tawaran yang disembunyikan admin; data lama tidak berubah.
ALTER TABLE "Listing" ADD COLUMN "hiddenByAdminAt" TIMESTAMP(3);
CREATE INDEX "Listing_hiddenByAdminAt_idx" ON "Listing"("hiddenByAdminAt");
