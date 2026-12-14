-- AlterTable
ALTER TABLE "ApprovalRule" ADD COLUMN     "stepDays" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "ApprovalStep" ADD COLUMN     "dueAt" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "EmployeeSchedule" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "isWorking" BOOLEAN NOT NULL,
    "workStart" TEXT NOT NULL,
    "workEnd" TEXT NOT NULL,
    "lunchStart" TEXT NOT NULL,
    "lunchEnd" TEXT NOT NULL,
    "creditHours" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvanceExpense" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "category" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "files" JSONB NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "claimantId" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "entryId" TEXT,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvanceExpense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeSchedule_date_idx" ON "EmployeeSchedule"("date");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeSchedule_personId_date_key" ON "EmployeeSchedule"("personId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceExpense_entryId_key" ON "AdvanceExpense"("entryId");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceExpense_requestId_key" ON "AdvanceExpense"("requestId");

-- CreateIndex
CREATE INDEX "AdvanceExpense_documentId_state_idx" ON "AdvanceExpense"("documentId", "state");

-- AddForeignKey
ALTER TABLE "AdvanceExpense" ADD CONSTRAINT "AdvanceExpense_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EmployeeSchedule" ADD CONSTRAINT "EmployeeSchedule_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE FUNCTION protect_employee_schedule() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r RECORD; d TEXT;
BEGIN
 FOR r IN SELECT x."personId", x.date FROM (SELECT CASE WHEN TG_OP <> 'INSERT' THEN OLD ELSE NEW END AS v UNION ALL SELECT CASE WHEN TG_OP <> 'DELETE' THEN NEW ELSE OLD END AS v) q CROSS JOIN LATERAL (SELECT (q.v)."personId", (q.v).date) x ORDER BY x.date
 LOOP
  PERFORM pg_advisory_xact_lock(hashtext('timesheet:' || to_char(r.date,'YYYY-MM')));
  SELECT "departmentId" INTO d FROM "Person" WHERE id=r."personId";
  IF EXISTS(SELECT 1 FROM "TimesheetClosure" c WHERE c.status='closed' AND c.year=EXTRACT(YEAR FROM r.date) AND c.month=EXTRACT(MONTH FROM r.date) AND (c."departmentId" IS NULL OR c."departmentId"=d)) THEN RAISE EXCEPTION 'TIMESHEET_CLOSED'; END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER protect_employee_schedule BEFORE INSERT OR UPDATE OR DELETE ON "EmployeeSchedule" FOR EACH ROW EXECUTE FUNCTION protect_employee_schedule();
