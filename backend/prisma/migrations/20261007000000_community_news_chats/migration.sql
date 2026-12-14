ALTER TYPE "CommunityChannelType" ADD VALUE IF NOT EXISTS 'CHAT';
ALTER TABLE "CommunityChannel" ADD COLUMN "isNews" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "memberIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "publisherIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "createdById" TEXT;
ALTER TABLE "CommunityMessage" ADD COLUMN "parentId" TEXT;
ALTER TABLE "CommunityMessage" ADD CONSTRAINT "CommunityMessage_parentId_fkey"
  FOREIGN KEY ("parentId") REFERENCES "CommunityMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "CommunityMessage_channelId_parentId_createdAt_idx" ON "CommunityMessage"("channelId", "parentId", "createdAt");
-- Preserve existing history in the first public channel.
UPDATE "CommunityChannel" SET "isNews" = true, "allowedRoles" = ARRAY[]::TEXT[]
WHERE "id" = (SELECT "id" FROM "CommunityChannel" WHERE "type" = 'GLOBAL' ORDER BY "createdAt", "id" LIMIT 1);
