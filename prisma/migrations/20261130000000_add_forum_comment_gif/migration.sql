-- Add optional gifUrl column to ForumComment for animated GIF comments.
ALTER TABLE "ForumComment"
  ADD COLUMN IF NOT EXISTS "gifUrl" TEXT;
