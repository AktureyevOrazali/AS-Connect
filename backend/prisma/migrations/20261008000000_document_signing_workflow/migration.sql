ALTER TABLE "Document" ADD COLUMN "approverId" TEXT,
  ADD COLUMN "submittedAt" TIMESTAMP(3), ADD COLUMN "signedAt" TIMESTAMP(3);
ALTER TABLE "Document" ADD CONSTRAINT "Document_approverId_fkey" FOREIGN KEY ("approverId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "Document_approverId_status_idx" ON "Document"("approverId", "status");
CREATE TABLE "DocumentSigning" (
  "documentId" TEXT NOT NULL PRIMARY KEY,
  "content" TEXT NOT NULL, "hash" TEXT NOT NULL, "cms" TEXT,
  "verifiedAt" TIMESTAMP(3), "signerName" TEXT, "serialNumber" TEXT,
  CONSTRAINT "DocumentSigning_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
