-- AlterTable
ALTER TABLE "TimesheetRecord" ADD COLUMN     "arrival" TEXT,
ADD COLUMN     "branchId" TEXT,
ADD COLUMN     "breaks" INTEGER DEFAULT 0,
ADD COLUMN     "departure" TEXT,
ADD COLUMN     "source" TEXT DEFAULT 'manual';

-- AddForeignKey
ALTER TABLE "TimesheetRecord" ADD CONSTRAINT "TimesheetRecord_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimesheetRecord" ADD CONSTRAINT "TimesheetRecord_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
