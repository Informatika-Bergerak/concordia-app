-- CreateTable
CREATE TABLE "ReportStatusNotification" (
    "id" SERIAL NOT NULL,
    "recipientId" INTEGER NOT NULL,
    "statusHistoryId" INTEGER NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportStatusNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReportStatusNotification_statusHistoryId_key" ON "ReportStatusNotification"("statusHistoryId");

-- CreateIndex
CREATE INDEX "ReportStatusNotification_recipientId_isRead_createdAt_idx" ON "ReportStatusNotification"("recipientId", "isRead", "createdAt");

-- AddForeignKey
ALTER TABLE "ReportStatusNotification" ADD CONSTRAINT "ReportStatusNotification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportStatusNotification" ADD CONSTRAINT "ReportStatusNotification_statusHistoryId_fkey" FOREIGN KEY ("statusHistoryId") REFERENCES "ReportStatusHistory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
