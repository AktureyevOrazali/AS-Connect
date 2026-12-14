CREATE TABLE "ApprovalDelegation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "principalId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "deputyId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "reason" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "revokedById" TEXT,
  CONSTRAINT "ApprovalDelegation_dates_check" CHECK ("endDate" >= "startDate"),
  CONSTRAINT "ApprovalDelegation_people_check" CHECK ("principalId" <> "deputyId")
);
CREATE INDEX "ApprovalDelegation_principalId_startDate_endDate_idx" ON "ApprovalDelegation"("principalId", "startDate", "endDate");
CREATE INDEX "ApprovalDelegation_deputyId_startDate_endDate_idx" ON "ApprovalDelegation"("deputyId", "startDate", "endDate");
ALTER TABLE "ApprovalStep" ADD COLUMN "actedById" TEXT;
ALTER TABLE "ApprovalStep" ADD CONSTRAINT "ApprovalStep_actedById_fkey" FOREIGN KEY ("actedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ApprovalStep_actedById_idx" ON "ApprovalStep"("actedById");
