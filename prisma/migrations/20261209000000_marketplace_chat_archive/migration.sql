-- Pesan status sistem tetap menggunakan jenis TEXT agar kompatibel dengan validasi isi pesan.
ALTER TABLE "ListingMessage" ADD COLUMN "isSystem" BOOLEAN NOT NULL DEFAULT false;

-- Arsip hanya berlaku pada kotak masuk penjual; percakapan tetap tersedia untuk pembeli.
ALTER TABLE "ListingConversation" ADD COLUMN "sellerArchivedAt" TIMESTAMP(3);

CREATE INDEX "ListingConversation_listingId_archive_lastMessageAt_idx"
ON "ListingConversation"("listingId", "sellerArchivedAt", "lastMessageAt");
