CREATE TABLE "EventModerationNotification" (
  "id" SERIAL NOT NULL,
  "recipientId" INTEGER NOT NULL,
  "eventId" INTEGER NOT NULL,
  "decision" "EventModerationStatus" NOT NULL,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventModerationNotification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EventModerationNotification_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EventModerationNotification_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "EventModerationNotification_recipientId_isRead_createdAt_idx" ON "EventModerationNotification"("recipientId", "isRead", "createdAt");
CREATE INDEX "EventModerationNotification_eventId_idx" ON "EventModerationNotification"("eventId");
