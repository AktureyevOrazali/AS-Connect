import { UserRole } from '@prisma/client';

export interface RequestUser {
  userId: string;
  email: string;
  role: UserRole;
  personId: string | null;
  departmentId: string | null;
  managedOrganizationId?: string | null;
}
