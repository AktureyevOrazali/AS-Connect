CREATE TABLE "TaskBoard" (
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "TaskBoard_pkey" PRIMARY KEY ("userId", "scope"),
    CONSTRAINT "TaskBoard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "TaskBoardPlacement" (
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "columnId" TEXT NOT NULL,
    CONSTRAINT "TaskBoardPlacement_pkey" PRIMARY KEY ("userId", "scope", "taskId"),
    CONSTRAINT "TaskBoardPlacement_userId_scope_fkey" FOREIGN KEY ("userId", "scope") REFERENCES "TaskBoard"("userId", "scope") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TaskBoardPlacement_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "GlobalTask"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TaskBoardPlacement_taskId_idx" ON "TaskBoardPlacement"("taskId");
