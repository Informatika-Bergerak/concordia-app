-- CreateEnum
CREATE TYPE "ListingMessageKind" AS ENUM ('TEXT', 'OFFER');

-- AlterTable
ALTER TABLE "Listing" ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ListingSave" (
    "listingId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingSave_pkey" PRIMARY KEY ("listingId","userId")
);

-- CreateTable
CREATE TABLE "ListingComment" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "parentId" INTEGER,
    "text" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingConversation" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "buyerId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "buyerUnread" INTEGER NOT NULL DEFAULT 0,
    "sellerUnread" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ListingConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ListingMessage" (
    "id" SERIAL NOT NULL,
    "conversationId" INTEGER NOT NULL,
    "senderId" INTEGER NOT NULL,
    "kind" "ListingMessageKind" NOT NULL DEFAULT 'TEXT',
    "text" TEXT,
    "offerAmount" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingMessage_pkey" PRIMARY KEY ("id"),
    -- Pesan teks wajib berisi teks; tawaran wajib berisi nominal (1 sampai 100 miliar, sama dengan harga).
    CONSTRAINT "ListingMessage_content_check" CHECK (
        ("kind" = 'TEXT' AND "text" IS NOT NULL AND "offerAmount" IS NULL)
        OR ("kind" = 'OFFER' AND "offerAmount" IS NOT NULL AND "offerAmount" > 0 AND "offerAmount" <= 100000000000)
    )
);

-- CreateIndex
CREATE INDEX "ListingSave_userId_createdAt_idx" ON "ListingSave"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ListingComment_listingId_createdAt_idx" ON "ListingComment"("listingId", "createdAt");

-- CreateIndex
CREATE INDEX "ListingComment_parentId_idx" ON "ListingComment"("parentId");

-- CreateIndex
CREATE INDEX "ListingConversation_buyerId_lastMessageAt_idx" ON "ListingConversation"("buyerId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "ListingConversation_listingId_lastMessageAt_idx" ON "ListingConversation"("listingId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "ListingConversation_listingId_buyerId_key" ON "ListingConversation"("listingId", "buyerId");

-- CreateIndex
CREATE INDEX "ListingMessage_conversationId_createdAt_idx" ON "ListingMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "ListingMessage_senderId_kind_idx" ON "ListingMessage"("senderId", "kind");

-- AddForeignKey
ALTER TABLE "ListingSave" ADD CONSTRAINT "ListingSave_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingSave" ADD CONSTRAINT "ListingSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingComment" ADD CONSTRAINT "ListingComment_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingComment" ADD CONSTRAINT "ListingComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingComment" ADD CONSTRAINT "ListingComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ListingComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingConversation" ADD CONSTRAINT "ListingConversation_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingConversation" ADD CONSTRAINT "ListingConversation_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingMessage" ADD CONSTRAINT "ListingMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ListingConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ListingMessage" ADD CONSTRAINT "ListingMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
