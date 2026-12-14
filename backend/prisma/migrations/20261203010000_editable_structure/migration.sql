ALTER TABLE "Department" ADD COLUMN "city" TEXT;
ALTER TABLE "User" ADD COLUMN "managedOrganizationId" TEXT;
CREATE INDEX "User_managedOrganizationId_idx" ON "User"("managedOrganizationId");
ALTER TABLE "User" ADD CONSTRAINT "User_managedOrganizationId_fkey"
  FOREIGN KEY ("managedOrganizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
