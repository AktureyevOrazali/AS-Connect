import { assertLeaderAssignment } from './leadership';
import { Prisma } from '@prisma/client';
const tx = { person: { findUnique: jest.fn() }, user: { count: jest.fn() } };
beforeEach(() => {
  jest.clearAllMocks();
  tx.person.findUnique.mockResolvedValue({ departmentId: 'team' });
});
it('allows multiple leaders in the same department', async () => {
  tx.user.count.mockResolvedValue(20);
  await expect(
    assertLeaderAssignment(tx as unknown as Prisma.TransactionClient, {
      id: 'new',
      personId: 'person',
      role: 'MANAGER',
      isActive: true,
    }),
  ).resolves.toBeUndefined();
  expect(tx.user.count).not.toHaveBeenCalled();
});
it('requires a department for a leader with report access', async () => {
  await expect(
    assertLeaderAssignment(tx as unknown as Prisma.TransactionClient, {
      personId: null,
      role: 'MANAGER',
      isActive: true,
    }),
  ).rejects.toThrow('карточка');
});
it('allows a department transfer without a single-leader restriction', async () => {
  await expect(
    assertLeaderAssignment(
      tx as unknown as Prisma.TransactionClient,
      {
        id: 'head',
        personId: 'person',
        role: 'BRANCH_DIRECTOR',
        isActive: true,
      },
      'destination',
    ),
  ).resolves.toBeUndefined();
});
