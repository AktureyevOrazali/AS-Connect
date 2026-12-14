DROP INDEX "Person_iin_idx";
CREATE INDEX "EnbekContract_organizationId_employeeIin_idx" ON "EnbekContract"("organizationId", "employeeIin");
