import { UserRole } from '@prisma/client';

export interface JwtPayload {
  demo?: boolean;
  credentialVersion?: number;
  sub: string;
  email: string;
  role: UserRole;
}
