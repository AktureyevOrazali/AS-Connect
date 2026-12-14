ALTER TABLE "Document" ADD COLUMN "clientDraftKey" TEXT;
CREATE UNIQUE INDEX "Document_authorId_clientDraftKey_key" ON "Document"("authorId", "clientDraftKey");
