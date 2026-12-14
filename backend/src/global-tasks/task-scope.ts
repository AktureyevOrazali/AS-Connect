import type { Prisma } from '@prisma/client';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

export function personalTaskScope(
  user: RequestUser,
  incomplete = false,
): Prisma.GlobalTaskWhereInput {
  const status = incomplete ? { status: { not: 'Выполнено' } } : {};
  return {
    OR: [
      {
        assignments: {
          some: { personId: user.personId || '__unlinked__', ...status },
        },
      },
      { selfAssigned: true, creatorId: user.userId, ...status },
    ],
  };
}
