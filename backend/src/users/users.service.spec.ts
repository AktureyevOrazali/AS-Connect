import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from '../prisma/prisma.service';

describe('UsersService role administration', () => {
  const actor = {
    userId: 'admin-1',
    email: 'admin@example.kz',
    role: 'DIRECTOR',
    personId: null,
    departmentId: null,
  } as const;
  const createTransaction = () => ({
    $executeRaw: jest.fn(),
    person: {
      update: jest.fn(),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ departmentId: 'old' }),
      findUnique: jest.fn().mockResolvedValue({ departmentId: 'department' }),
    },
    user: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    },
    auditLog: { create: jest.fn<Promise<unknown>, [unknown]>() },
  });
  const createPrisma = () => ({
    user: { findUnique: jest.fn() },
    $transaction: jest.fn(
      (callback: (client: ReturnType<typeof createTransaction>) => unknown) =>
        callback(tx),
    ),
  });
  let prisma: ReturnType<typeof createPrisma>;
  let tx: ReturnType<typeof createTransaction>;
  let service: UsersService;

  beforeEach(() => {
    tx = createTransaction();
    tx.user.count.mockResolvedValue(0);
    prisma = createPrisma();
    service = new UsersService(prisma as unknown as PrismaService);
  });

  it('prevents a director from changing their own role', async () => {
    await expect(
      service.update(actor.userId, { role: 'NONE' }, actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('does not allow attaching a demo identity to an employee', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'demo',
      email: 'manager@demo.azia.local',
      role: 'MANAGER',
      isActive: false,
      personId: null,
    });
    await expect(
      service.update('demo', { personId: 'employee', isActive: true }, actor),
    ).rejects.toThrow('Демо-профиль');
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('revokes old sessions when the director disables an account', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'employee',
      isActive: true,
      role: 'NONE',
    });
    tx.user.update.mockResolvedValue({ id: 'employee', isActive: false });
    await service.update('employee', { isActive: false }, actor);
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { isActive: false, credentialVersion: { increment: 1 } },
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalled();
  });

  it('preserves the last active DIRECTOR and writes role changes to audit', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'admin-2',
      role: 'DIRECTOR',
      isActive: true,
      personId: null,
    });
    tx.user.count.mockResolvedValue(1);
    await expect(
      service.update('admin-2', { role: 'NONE' }, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it('assigns a role and department to the existing employee account atomically', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'u',
      role: 'NONE',
      isActive: true,
      personId: 'p',
    });
    tx.user.update.mockResolvedValue({
      id: 'u',
      role: 'MANAGER',
      isActive: true,
      personId: 'p',
    });
    await service.update(
      'u',
      { role: 'MANAGER', departmentId: 'department' },
      actor,
    );
    expect(tx.person.update).toHaveBeenCalledWith({
      where: { id: 'p' },
      data: { departmentId: 'department' },
    });
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { role: 'MANAGER' } }),
    );
    expect(tx.auditLog.create.mock.calls[0]?.[0]).toHaveProperty(
      'data.action',
      expect.stringContaining('"departmentId":"old"'),
    );
  });
  it('records the old and new role when the change is allowed', async () => {
    tx.user.findUnique.mockResolvedValue({
      id: 'user-2',
      role: 'NONE',
      isActive: false,
      personId: null,
    });
    tx.user.update.mockResolvedValue({
      id: 'user-2',
      role: 'MANAGER',
      isActive: true,
      personId: 'person-2',
    });
    tx.auditLog.create.mockResolvedValue({});
    await service.update(
      'user-2',
      { role: 'MANAGER', isActive: true, personId: 'person-2' },
      actor,
    );
    expect(tx.auditLog.create.mock.calls[0]?.[0]).toMatchObject({
      data: { userId: actor.userId, type: 'USER', object: 'user-2' },
    });
    expect(tx.auditLog.create.mock.calls[0]?.[0]).toHaveProperty(
      'data.action',
      expect.stringContaining('MANAGER'),
    );
  });
});
