import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { DocumentsService } from './documents.service';

describe('DocumentsService.create scope', () => {
  const manager: RequestUser = {
    userId: 'manager',
    email: 'manager@test.local',
    role: 'MANAGER',
    personId: null,
    departmentId: 'own-department',
  };
  const prisma = {
    person: { findUnique: jest.fn() },
    department: { findMany: jest.fn() },
    document: { create: jest.fn() },
  };
  const service = new DocumentsService(prisma as unknown as PrismaService);
  const dto = (departmentId: string) =>
    ({
      type: 'LETTER',
      departmentId,
      personId: 'person',
    }) as never;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.person.findUnique.mockResolvedValue({
      departmentId: 'own-department',
      user: { id: 'employee' },
    });
    prisma.department.findMany.mockResolvedValue([
      { id: 'own-department', parentId: null },
      { id: 'foreign-department', parentId: null },
    ]);
    prisma.document.create.mockResolvedValue({ id: 'document' });
  });

  it('rejects a document assigned to a department outside manager scope', async () => {
    prisma.person.findUnique.mockResolvedValue({
      departmentId: 'foreign-department',
      user: { id: 'employee' },
    });
    await expect(
      service.create(dto('foreign-department'), manager),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.document.create).not.toHaveBeenCalled();
  });

  it('allows a document assigned within manager scope', async () => {
    await service.create(dto('own-department'), manager);
    expect(prisma.document.create).toHaveBeenCalledTimes(1);
  });
});
