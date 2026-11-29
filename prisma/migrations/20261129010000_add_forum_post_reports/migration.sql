-- Add forum post reporting without removing existing report data.
ALTER TYPE "ReportCategory" ADD VALUE IF NOT EXISTS 'KONTEN_FORUM';

ALTER TABLE "Report"
  ADD COLUMN IF NOT EXISTS "forumPostId" INTEGER;

CREATE INDEX IF NOT EXISTS "Report_forumPostId_idx"
  ON "Report"("forumPostId");

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'Report_forumPostId_fkey'
  ) THEN
    ALTER TABLE "Report"
      ADD CONSTRAINT "Report_forumPostId_fkey"
      FOREIGN KEY ("forumPostId") REFERENCES "ForumPost"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $do$;
