CREATE TABLE "EnbekRequest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "employerBin" TEXT NOT NULL,
    "departmentId" TEXT,
    "periodBegin" TEXT,
    "periodEnd" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "EnbekContract" (
    "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "contractId" TEXT NOT NULL,
    "personId" TEXT NOT NULL REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "employeeIin" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    PRIMARY KEY ("organizationId", "contractId")
);

CREATE INDEX "EnbekRequest_expiresAt_idx" ON "EnbekRequest"("expiresAt");
CREATE INDEX "EnbekContract_personId_organizationId_idx" ON "EnbekContract"("personId", "organizationId");
CREATE INDEX "Person_iin_idx" ON "Person"("iin");
