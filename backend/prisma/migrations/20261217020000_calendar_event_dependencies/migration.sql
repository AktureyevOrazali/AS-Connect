ALTER TABLE "CalendarEvent" ADD COLUMN "predecessorId" TEXT;

ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_predecessorId_fkey"
    FOREIGN KEY ("predecessorId") REFERENCES "CalendarEvent"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

CREATE INDEX "CalendarEvent_predecessorId_idx" ON "CalendarEvent"("predecessorId");
