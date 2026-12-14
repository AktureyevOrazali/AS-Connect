-- AlterTable
ALTER TABLE "skud_events" ADD COLUMN "department" TEXT;

-- CreateIndex
CREATE INDEX "skud_events_department_idx" ON "skud_events"("department");
