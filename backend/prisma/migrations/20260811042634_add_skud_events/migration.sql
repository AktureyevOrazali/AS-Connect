-- CreateTable
CREATE TABLE "skud_events" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT,
    "eventTime" TIMESTAMP(3),
    "eventDate" TIMESTAMP(3),
    "eventTimeOnly" TEXT,
    "authResult" TEXT,
    "authType" TEXT,
    "deviceName" TEXT,
    "deviceSerial" TEXT,
    "resourceName" TEXT,
    "readerName" TEXT,
    "firstName" TEXT,
    "lastName" TEXT,
    "personName" TEXT,
    "peopleGroup" TEXT,
    "cardNo" TEXT,
    "direction" TEXT,
    "directionIn" TEXT,
    "directionOut" TEXT,
    "temperature" TEXT,
    "temperatureStatus" TEXT,
    "maskStatus" TEXT,
    "workStatus" TEXT,
    "rawData" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skud_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "skud_events_eventDate_idx" ON "skud_events"("eventDate");

-- CreateIndex
CREATE INDEX "skud_events_cardNo_idx" ON "skud_events"("cardNo");

-- CreateIndex
CREATE INDEX "skud_events_employeeId_idx" ON "skud_events"("employeeId");

-- CreateIndex
CREATE INDEX "skud_events_personName_idx" ON "skud_events"("personName");
