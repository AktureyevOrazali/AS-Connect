CREATE TABLE "AdvanceExpenseSignature" (
  "expenseId" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "hash" TEXT NOT NULL,
  "cms" TEXT NOT NULL,
  "signerName" TEXT NOT NULL,
  "serialNumber" TEXT,
  "verifiedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AdvanceExpenseSignature_pkey" PRIMARY KEY ("expenseId"),
  CONSTRAINT "AdvanceExpenseSignature_expenseId_fkey"
    FOREIGN KEY ("expenseId") REFERENCES "AdvanceExpense"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
