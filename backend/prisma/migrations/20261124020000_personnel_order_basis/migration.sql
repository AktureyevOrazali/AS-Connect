ALTER TABLE "Document" ADD COLUMN "sourceDocumentId" TEXT;
ALTER TABLE "Document" ADD COLUMN "sourceHash" TEXT;
CREATE UNIQUE INDEX "Document_sourceDocumentId_key" ON "Document"("sourceDocumentId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only rules change. Submitted snapshots and approval steps remain immutable.
UPDATE "ApprovalRule" r SET
  "approverIds" = ARRAY[r."approverIds"[1], r."approverIds"[3], r."approverIds"[2]],
  "stepDays" = CASE WHEN cardinality(r."stepDays") = 3
    THEN ARRAY[r."stepDays"[1], r."stepDays"[3], r."stepDays"[2]] ELSE r."stepDays" END
FROM "User" division, "User" specialist
WHERE cardinality(r."approverIds") = 3
  AND division.id = r."approverIds"[2] AND division.role = 'BRANCH_DIRECTOR'
  AND specialist.id = r."approverIds"[3] AND specialist.role IN ('HR', 'ACCOUNTING');
