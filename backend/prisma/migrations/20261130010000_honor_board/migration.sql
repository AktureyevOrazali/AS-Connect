CREATE TABLE "HonorNomination" (
  "id" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "personId" TEXT NOT NULL,
  "nominatorId" TEXT NOT NULL,
  "employeeName" TEXT NOT NULL,
  "position" TEXT,
  "departmentId" TEXT,
  "departmentName" TEXT NOT NULL,
  "nominatorName" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "HonorNomination_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "HonorNomination_score_check" CHECK ("score" BETWEEN 1 AND 100),
  CONSTRAINT "HonorNomination_month_check" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "HonorNomination_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "HonorNomination_nominatorId_fkey" FOREIGN KEY ("nominatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "HonorNomination_month_personId_key" ON "HonorNomination"("month", "personId");
CREATE INDEX "HonorNomination_month_score_createdAt_id_idx" ON "HonorNomination"("month", "score" DESC, "createdAt", "id");
