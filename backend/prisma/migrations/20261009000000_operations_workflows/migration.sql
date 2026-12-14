-- CreateTable
CREATE TABLE "ApprovalStep" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "hash" TEXT,
    "cms" TEXT,
    "signedAt" TIMESTAMP(3),
    "signerName" TEXT,
    "serialNumber" TEXT,

    CONSTRAINT "ApprovalStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApprovalRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "documentType" "DocumentType" NOT NULL,
    "departmentId" TEXT,
    "minAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "approverIds" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApprovalRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimesheetReview" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "hash" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "reviewedBy" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimesheetReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimesheetClosure" (
    "key" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "departmentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'closed',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "snapshot" JSONB NOT NULL,
    "hash" TEXT NOT NULL,
    "closedBy" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimesheetClosure_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "TimesheetClosureVersion" (
    "id" TEXT NOT NULL,
    "closureKey" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "snapshot" JSONB NOT NULL,
    "hash" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimesheetClosureVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdvanceEntry" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "note" TEXT NOT NULL,
    "attachmentId" TEXT,
    "createdBy" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvanceEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationRead" (
    "userId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationRead_pkey" PRIMARY KEY ("userId","eventId")
);

-- CreateIndex
CREATE INDEX "ApprovalStep_userId_state_idx" ON "ApprovalStep"("userId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "ApprovalStep_documentId_position_key" ON "ApprovalStep"("documentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "TimesheetReview_personId_date_key" ON "TimesheetReview"("personId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "TimesheetClosureVersion_closureKey_revision_key" ON "TimesheetClosureVersion"("closureKey", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceEntry_requestId_key" ON "AdvanceEntry"("requestId");

-- CreateIndex
CREATE INDEX "AdvanceEntry_documentId_date_idx" ON "AdvanceEntry"("documentId", "date");

-- AddForeignKey
ALTER TABLE "ApprovalStep" ADD CONSTRAINT "ApprovalStep_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApprovalStep" ADD CONSTRAINT "ApprovalStep_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimesheetClosureVersion" ADD CONSTRAINT "TimesheetClosureVersion_closureKey_fkey" FOREIGN KEY ("closureKey") REFERENCES "TimesheetClosure"("key") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceEntry" ADD CONSTRAINT "AdvanceEntry_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
