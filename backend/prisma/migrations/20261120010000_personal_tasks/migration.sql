ALTER TABLE "GlobalTask" ADD COLUMN "selfAssigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "GlobalTask_creatorId_selfAssigned_idx" ON "GlobalTask"("creatorId", "selfAssigned");
