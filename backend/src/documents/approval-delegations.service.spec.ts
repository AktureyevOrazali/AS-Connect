/* Jest asymmetric matchers intentionally return untyped matcher values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { ApprovalDelegationsService } from './approval-delegations.service';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Approval delegation setup', () => {
  const user: RequestUser = {
    userId: 'principal',
    role: 'MANAGER',
    personId: null,
    departmentId: null,
    email: 'test@local',
  };
  const record = {
    id: 'grant',
    principalId: user.userId,
    deputyId: 'deputy',
    startDate: new Date('2026-11-09'),
    endDate: new Date('2026-11-10'),
    reason: 'Отпуск',
    revokedAt: null,
  };
  const tx = {
    $executeRaw: jest.fn(),
    user: { findMany: jest.fn() },
    approvalDelegation: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    auditLog: { create: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: jest.fn((callback: (value: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const service = new ApprovalDelegationsService(
    db as unknown as PrismaService,
  );
  const dto = {
    deputyId: 'deputy',
    startDate: '2026-11-09',
    endDate: '2026-11-10',
    reason: 'Отпуск',
  };
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-11-09T12:00:00Z'));
    tx.user.findMany.mockResolvedValue([{ id: user.userId }, { id: 'deputy' }]);
    tx.approvalDelegation.findFirst.mockResolvedValue(null);
    tx.approvalDelegation.create.mockResolvedValue(record);
    tx.approvalDelegation.findUnique.mockResolvedValue(record);
    tx.approvalDelegation.update.mockResolvedValue({
      ...record,
      revokedAt: new Date(),
    });
  });
  afterEach(() => jest.useRealTimers());
  it('creates a self-delegation and audit entry under a transaction lock', async () => {
    expect(await service.create(dto, user)).toEqual(record);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.approvalDelegation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          principalId: user.userId,
          createdById: user.userId,
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it('does not let employees grant access or managers delegate someone else’s authority', async () => {
    await expect(
      service.create(dto, { ...user, role: 'NONE' }),
    ).rejects.toThrow('Настраивать');
    await expect(
      service.create({ ...dto, principalId: 'other' }, user),
    ).rejects.toThrow('Настраивать');
    expect(tx.approvalDelegation.create).not.toHaveBeenCalled();
  });
  it('rejects self assignment, invalid dates, overlaps and delegation chains', async () => {
    await expect(
      service.create({ ...dto, deputyId: user.userId }, user),
    ).rejects.toThrow('самого себя');
    await expect(
      service.create({ ...dto, startDate: '2026-02-30' }, user),
    ).rejects.toThrow('корректный период');
    await expect(
      service.create({ ...dto, endDate: '2026-11-08' }, user),
    ).rejects.toThrow('корректный период');
    tx.approvalDelegation.findFirst.mockResolvedValue(record);
    await expect(service.create(dto, user)).rejects.toThrow('пересекается');
    expect(tx.approvalDelegation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [
            { principalId: user.userId },
            { principalId: dto.deputyId },
            { deputyId: user.userId },
          ],
        }),
      }),
    );
    expect(tx.approvalDelegation.create).not.toHaveBeenCalled();
  });
  it('revokes without deleting history and rejects revocation by another manager', async () => {
    await service.revoke(record.id, user);
    expect(tx.approvalDelegation.update).toHaveBeenCalledWith({
      where: { id: record.id },
      data: { revokedAt: expect.any(Date), revokedById: user.userId },
    });
    await expect(
      service.revoke(record.id, { ...user, userId: 'other' }),
    ).rejects.toThrow('Настраивать');
  });
  it('scopes and paginates the list for a manager', async () => {
    await service.list(user);
    expect(tx.approvalDelegation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ principalId: user.userId }, { deputyId: user.userId }],
        },
      }),
    );
  });
});
