-- CreateTable
CREATE TABLE "ForumPostVideo" (
    "id" SERIAL NOT NULL,
    "postId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "format" TEXT,
    "bytes" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ForumPostVideo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ForumPostVideo_publicId_key" ON "ForumPostVideo"("publicId");
CREATE INDEX "ForumPostVideo_postId_idx" ON "ForumPostVideo"("postId");

-- AddForeignKey
ALTER TABLE "ForumPostVideo" ADD CONSTRAINT "ForumPostVideo_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ForumPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;
