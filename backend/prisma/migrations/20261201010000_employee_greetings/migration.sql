BEGIN;

ALTER TABLE "Person" ADD COLUMN "welcomeSeenAt" TIMESTAMP(3),
ADD COLUMN "birthdaySeenOn" TEXT;

UPDATE "Person" AS person
SET "welcomeSeenAt" = admission."welcomeSeenAt"
FROM "EmployeeAdmission" AS admission
WHERE person.id = admission."personId" AND admission."welcomeSeenAt" IS NOT NULL;

ALTER TABLE "EmployeeAdmission" DROP COLUMN "welcomeSeenAt";

COMMIT;
