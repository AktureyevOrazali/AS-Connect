ALTER TABLE "GlobalTaskSubtask"
  ALTER COLUMN "assignmentId" DROP NOT NULL,
  ADD COLUMN "selfTaskId" TEXT,
  ADD CONSTRAINT "GlobalTaskSubtask_selfTaskId_fkey"
    FOREIGN KEY ("selfTaskId") REFERENCES "GlobalTask"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "GlobalTaskSubtask_one_parent_check"
    CHECK (("assignmentId" IS NULL) <> ("selfTaskId" IS NULL));

CREATE INDEX "GlobalTaskSubtask_selfTaskId_position_idx"
  ON "GlobalTaskSubtask"("selfTaskId", "position");
