CREATE TABLE "GlobalTaskSubtask" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Назначено',
    "position" INTEGER NOT NULL,
    CONSTRAINT "GlobalTaskSubtask_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GlobalTaskSubtask_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "GlobalTaskAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "GlobalTaskSubtask_assignmentId_position_idx" ON "GlobalTaskSubtask"("assignmentId", "position");
