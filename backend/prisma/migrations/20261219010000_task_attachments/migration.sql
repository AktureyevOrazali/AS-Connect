CREATE TABLE "GlobalTaskAttachment" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    CONSTRAINT "GlobalTaskAttachment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GlobalTaskAttachment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "GlobalTask"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "GlobalTaskAttachment_taskId_position_idx" ON "GlobalTaskAttachment"("taskId", "position");
