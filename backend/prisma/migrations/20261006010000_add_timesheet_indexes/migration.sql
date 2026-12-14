-- CreateIndex
CREATE INDEX "TimesheetRecord_personId_date_idx" ON "TimesheetRecord"("personId", "date");

-- CreateIndex
CREATE INDEX "TimesheetRecord_departmentId_date_idx" ON "TimesheetRecord"("departmentId", "date");

-- CreateIndex
CREATE INDEX "TimesheetRecord_date_idx" ON "TimesheetRecord"("date");

-- CreateIndex
CREATE INDEX "TimesheetSettings_year_month_departmentId_idx" ON "TimesheetSettings"("year", "month", "departmentId");
