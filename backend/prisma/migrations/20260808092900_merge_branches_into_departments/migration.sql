BEGIN;

-- 1. Remove foreign key constraints referencing the old Branch table
ALTER TABLE "Branch" DROP CONSTRAINT IF EXISTS "Branch_parentId_fkey";
ALTER TABLE "Department" DROP CONSTRAINT IF EXISTS "Department_branchId_fkey";
ALTER TABLE "Person" DROP CONSTRAINT IF EXISTS "Person_branchId_fkey";
ALTER TABLE "Document" DROP CONSTRAINT IF EXISTS "Document_branchId_fkey";
ALTER TABLE "Meeting" DROP CONSTRAINT IF EXISTS "Meeting_branchId_fkey";
ALTER TABLE "Vacation" DROP CONSTRAINT IF EXISTS "Vacation_branchId_fkey";
ALTER TABLE "TimesheetRecord" DROP CONSTRAINT IF EXISTS "TimesheetRecord_branchId_fkey";

-- 2. Make branchId nullable so we can insert root departments
ALTER TABLE "Department" ALTER COLUMN "branchId" DROP NOT NULL;

-- 3. Add new hierarchy columns to Department
ALTER TABLE "Department" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "Department" ADD COLUMN "parentId" TEXT;

-- 4. Migrate branches into root departments (reuse Branch id as Department id)
INSERT INTO "Department" ("id", "legacyId", "name", "organizationId", "parentId", "createdAt", "updatedAt")
SELECT "id", "legacyId", "name", "organizationId", "parentId", NOW(), NOW()
FROM "Branch";

-- 4. Point existing departments to their new parent department (former branch)
UPDATE "Department" d
SET "parentId" = b."id"
FROM "Branch" b
WHERE d."branchId" = b."id";

-- 5. Set organizationId on all departments from their former branch
UPDATE "Department" d
SET "organizationId" = b."organizationId"
FROM "Branch" b
WHERE d."branchId" = b."id";

-- 6. Person: branchId is no longer needed, departmentId already points to a Department
-- Preserve people assigned only to a branch by linking them to the new root department.
UPDATE "Person" SET "departmentId" = COALESCE("departmentId", "branchId");
ALTER TABLE "Person" DROP COLUMN "branchId";

-- 7. Document: branchId -> departmentId
ALTER TABLE "Document" ADD COLUMN "departmentId" TEXT;
UPDATE "Document" SET "departmentId" = "branchId";
ALTER TABLE "Document" DROP COLUMN "branchId";

-- 8. Vacation: branchId -> departmentId
ALTER TABLE "Vacation" ADD COLUMN "departmentId" TEXT;
UPDATE "Vacation" SET "departmentId" = "branchId";
ALTER TABLE "Vacation" DROP COLUMN "branchId";

-- 9. Meeting: branchId -> departmentId
ALTER TABLE "Meeting" ADD COLUMN "departmentId" TEXT;
UPDATE "Meeting" SET "departmentId" = "branchId";
ALTER TABLE "Meeting" DROP COLUMN "branchId";

-- 10. TimesheetSettings: branchId -> departmentId
ALTER TABLE "TimesheetSettings" ADD COLUMN "departmentId" TEXT;
UPDATE "TimesheetSettings" SET "departmentId" = "branchId";
ALTER TABLE "TimesheetSettings" DROP COLUMN "branchId";

-- 11. TimesheetRecord: branchId -> departmentId
ALTER TABLE "TimesheetRecord" ADD COLUMN "departmentId" TEXT;
UPDATE "TimesheetRecord" SET "departmentId" = "branchId";
ALTER TABLE "TimesheetRecord" DROP COLUMN "branchId";

-- 12. AuditLog: branchId -> departmentId
ALTER TABLE "AuditLog" ADD COLUMN "departmentId" TEXT;
UPDATE "AuditLog" SET "departmentId" = "branchId";
ALTER TABLE "AuditLog" DROP COLUMN "branchId";

-- 13. Remove old branchId column from Department
ALTER TABLE "Department" DROP COLUMN "branchId";

-- 14. Drop the old Branch table
DROP TABLE "Branch";

-- 15. Enforce required fields and add new foreign keys
ALTER TABLE "Department" ALTER COLUMN "organizationId" SET NOT NULL;
ALTER TABLE "Department" ADD CONSTRAINT "Department_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Department" ADD CONSTRAINT "Department_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Document" ALTER COLUMN "departmentId" SET NOT NULL;
ALTER TABLE "Document" ADD CONSTRAINT "Document_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Vacation" ALTER COLUMN "departmentId" SET NOT NULL;
ALTER TABLE "Vacation" ADD CONSTRAINT "Vacation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Meeting" ALTER COLUMN "departmentId" SET NOT NULL;
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TimesheetRecord" ADD CONSTRAINT "TimesheetRecord_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
