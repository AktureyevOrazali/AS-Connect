CREATE INDEX "Person_name_id_idx" ON "Person"("name", "id");
CREATE INDEX "Person_departmentId_status_idx" ON "Person"("departmentId", "status");
CREATE INDEX "AuditLog_date_id_idx" ON "AuditLog"("date", "id");
CREATE INDEX "AuditLog_userId_date_idx" ON "AuditLog"("userId", "date");
CREATE INDEX "AuditLog_departmentId_date_idx" ON "AuditLog"("departmentId", "date");
