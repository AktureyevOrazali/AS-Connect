ALTER TABLE "Person" ADD COLUMN "hireRequired" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "EmployeeAdmission" (
    "personId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "admittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "welcomeSeenAt" TIMESTAMP(3),
    CONSTRAINT "EmployeeAdmission_pkey" PRIMARY KEY ("personId")
);
CREATE UNIQUE INDEX "EmployeeAdmission_documentId_key" ON "EmployeeAdmission"("documentId");
ALTER TABLE "EmployeeAdmission" ADD CONSTRAINT "EmployeeAdmission_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeAdmission" ADD CONSTRAINT "EmployeeAdmission_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
