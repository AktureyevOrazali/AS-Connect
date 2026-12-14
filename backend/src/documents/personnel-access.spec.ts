import { ForbiddenException } from '@nestjs/common';
import { UserRole, DocumentType } from '@prisma/client';
import { DocumentsService } from './documents.service';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Personnel documents in the common register', () => {
  const prisma = {
    person: { findUnique: jest.fn() },
    document: { create: jest.fn(), update: jest.fn() },
    approvalDelegation: { findMany: jest.fn() },
  };
  const service = new DocumentsService(prisma as unknown as PrismaService);
  const user = (role: UserRole): RequestUser => ({
    userId: 'author',
    role,
    email: 'test@example.test',
    personId: 'person',
    departmentId: 'department',
  });
  const dto = {
    type: DocumentType.HR_CHANGE,
    personId: 'person',
    departmentId: 'department',
    subject: 'Приказ',
    data: { hrKind: 'HIRE' },
  };
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    prisma.person.findUnique.mockResolvedValue({
      departmentId: 'department',
      user: { id: 'author' },
    });
    prisma.document.create.mockResolvedValue({ id: 'new-order' });
    prisma.approvalDelegation.findMany.mockResolvedValue([]);
  });
  it.each([UserRole.HR, UserRole.DIRECTOR])(
    'allows %s to create an order',
    async (role) => {
      await expect(service.create(dto, user(role))).resolves.toEqual({
        id: 'new-order',
      });
      expect(prisma.document.create).toHaveBeenCalledTimes(1);
    },
  );
  it.each([
    UserRole.NONE,
    UserRole.ADMIN,
    UserRole.MANAGER,
    UserRole.BRANCH_DIRECTOR,
    UserRole.DEPUTY,
    UserRole.ACCOUNTING,
  ])('blocks direct order creation by %s', async (role) => {
    await expect(service.create(dto, user(role))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.document.create).not.toHaveBeenCalled();
    expect(prisma.person.findUnique).not.toHaveBeenCalled();
  });
  it('gives HR the submitted personnel register without exposing other authors’ unpublished drafts', async () => {
    const where = await service.accessWhere(user(UserRole.HR));
    expect(where.OR).toContainEqual({
      type: { in: ['HR_CHANGE', 'LEAVE'] },
      status: { notIn: ['Черновик', 'Создано', 'На подпись автора'] },
    });
    expect(where.OR).toContainEqual({ authorId: 'author' });
    expect(where.AND).toEqual([
      {
        OR: [{ status: { not: 'На подпись автора' } }, { authorId: 'author' }],
      },
    ]);
  });
  it('does not extend an employee’s access to the personnel register', async () => {
    const where = await service.accessWhere(user(UserRole.NONE));
    expect(where.OR?.some((condition) => 'type' in condition)).toBe(false);
  });
  it('blocks editing a historic self-authored HR order after the author loses the HR role', async () => {
    jest.spyOn(service, 'findOne').mockResolvedValue({
      id: 'old-order',
      type: DocumentType.HR_CHANGE,
      authorId: 'author',
      status: 'Черновик',
    } as never);
    await expect(
      service.update('old-order', { subject: 'Подмена' }, user(UserRole.NONE)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.document.update).not.toHaveBeenCalled();
  });
});
