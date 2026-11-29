-- Add ForumCommentLike table for likes on forum comments.
CREATE TABLE IF NOT EXISTS "ForumCommentLike" (
  "id" SERIAL NOT NULL,
  "commentId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ForumCommentLike_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ForumCommentLike_commentId_userId_key"
  ON "ForumCommentLike"("commentId", "userId");

CREATE INDEX IF NOT EXISTS "ForumCommentLike_userId_idx"
  ON "ForumCommentLike"("userId");

CREATE INDEX IF NOT EXISTS "ForumCommentLike_commentId_idx"
  ON "ForumCommentLike"("commentId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ForumCommentLike_commentId_fkey'
  ) THEN
    ALTER TABLE "ForumCommentLike"
      ADD CONSTRAINT "ForumCommentLike_commentId_fkey"
      FOREIGN KEY ("commentId") REFERENCES "ForumComment"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ForumCommentLike_userId_fkey'
  ) THEN
    ALTER TABLE "ForumCommentLike"
      ADD CONSTRAINT "ForumCommentLike_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
