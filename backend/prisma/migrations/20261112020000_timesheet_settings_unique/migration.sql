CREATE UNIQUE INDEX "TimesheetSettings_year_month_departmentId_key"
ON "TimesheetSettings"("year", "month", "departmentId");
-- PostgreSQL ordinary uniqueness treats NULLs as distinct; global settings need a separate index.
CREATE UNIQUE INDEX "TimesheetSettings_global_year_month_key"
ON "TimesheetSettings"("year", "month") WHERE "departmentId" IS NULL;
