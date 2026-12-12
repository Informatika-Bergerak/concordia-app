CREATE TYPE "EventModerationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Event"
ADD COLUMN "moderationStatus" "EventModerationStatus" NOT NULL DEFAULT 'APPROVED';

CREATE INDEX "Event_moderationStatus_idx" ON "Event"("moderationStatus");
