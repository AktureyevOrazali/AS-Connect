ALTER TABLE "GlobalTask" ADD COLUMN "creatorId" TEXT;
ALTER TABLE "GlobalTask" ADD CONSTRAINT "GlobalTask_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE TABLE "GlobalTaskAssignment" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "personId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'Назначено',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "GlobalTaskAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GlobalTaskAssignment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "GlobalTask"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "GlobalTaskAssignment_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "GlobalTaskAssignment_status_check" CHECK ("status" IN ('Назначено', 'В работе', 'Выполнено'))
);
CREATE UNIQUE INDEX "GlobalTaskAssignment_taskId_personId_key" ON "GlobalTaskAssignment"("taskId", "personId");
CREATE INDEX "GlobalTaskAssignment_personId_status_idx" ON "GlobalTaskAssignment"("personId", "status");
-- Preserve legacy assignments only where an exact name resolves unambiguously.
INSERT INTO "GlobalTaskAssignment" ("id", "taskId", "personId", "status", "createdAt")
SELECT gen_random_uuid()::text, t."id", p."id", CASE WHEN t."status" = 'Выполнено' THEN 'Выполнено' ELSE 'В работе' END, t."createdAt"
FROM "GlobalTask" t CROSS JOIN "Person" p
WHERE (SELECT count(*) FROM "Person" other WHERE lower(trim(other."name")) = lower(trim(p."name"))) = 1
AND EXISTS (SELECT 1 FROM regexp_split_to_table(t."owners", E'[,;\\n]') owner WHERE lower(trim(owner)) = lower(trim(p."name")));
