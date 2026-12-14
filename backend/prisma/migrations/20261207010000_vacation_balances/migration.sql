CREATE TABLE "VacationBalance" (
    "personId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "asOf" DATE NOT NULL,
    "hireDate" DATE,
    "accruedDays" INTEGER,
    "usedDays" INTEGER,
    "remainingDays" INTEGER NOT NULL,
    "sourceSheet" TEXT NOT NULL,
    "sourceRow" INTEGER NOT NULL,

    CONSTRAINT "VacationBalance_pkey" PRIMARY KEY ("personId","organizationId","asOf"),
    CONSTRAINT "VacationBalance_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VacationBalance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "VacationBalance_organizationId_asOf_idx" ON "VacationBalance"("organizationId", "asOf");
