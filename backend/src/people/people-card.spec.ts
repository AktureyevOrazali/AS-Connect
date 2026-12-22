import { ExecutionContext, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { Reflector } from '@nestjs/core';
import { validateSync } from 'class-validator';
import { PeopleController } from './people.controller';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UpdatePersonNotesDto } from './dto/update-person-notes.dto';
import { PeopleService } from './people.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Employee card', () => {
  const person = {
    id: 'person',
    name: 'Employee',
    department: { organization: { id: 'org', name: 'Organization' } },
    dossier: { notes: 'Existing note' },
  };
  let prisma: {
    person: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    dossier: { upsert: jest.Mock };
    enbekContract: {
      findMany: jest.Mock<
        Promise<unknown[]>,
        [Prisma.EnbekContractFindManyArgs]
      >;
    };
  };
  let service: PeopleService;
  beforeEach(() => {
    prisma = {
      person: {
        findUnique: jest.fn().mockResolvedValue(person),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn(),
      },
      dossier: { upsert: jest.fn().mockResolvedValue({ notes: 'Updated' }) },
      enbekContract: {
        findMany: jest.fn<
          Promise<unknown[]>,
          [Prisma.EnbekContractFindManyArgs]
        >(),
      },
    };
    service = new PeopleService(prisma as unknown as PrismaService);
  });
  it('includes organization and notes without exposing the rest of the dossier or user credentials', async () => {
    expect(await service.findOne('person')).toEqual(person);
    expect(prisma.person.findUnique).toHaveBeenCalledWith({
      where: { id: 'person' },
      include: {
        department: { include: { organization: true } },
        user: { select: { id: true, role: true, managedOrganizationId: true } },
        dossier: { select: { notes: true, birthDate: true } },
      },
    });
  });
  it('updates only notes and preserves other dossier fields', async () => {
    await service.updateNotes('person', 'Updated');
    expect(prisma.dossier.upsert).toHaveBeenCalledWith({
      where: { personId: 'person' },
      create: { personId: 'person', notes: 'Updated' },
      update: { notes: 'Updated' },
      select: { notes: true },
    });
  });
  it('shows the full name, avatar, active contracts and assigned departments from linked employers', async () => {
    const iin = '960820300000';
    const main = {
      ...person,
      iin,
      photo: '/avatar.png',
      user: { id: 'account' },
      department: { organizationId: 'org' },
      createdAt: new Date(2020, 0, 1),
    };
    const imported = {
      id: 'imported',
      name: 'Петров Иван Сергеевич',
      iin: null,
      photo: null,
      department: { organizationId: 'other' },
      createdAt: new Date(2021, 0, 1),
      enbekContracts: [{ organizationId: 'other', employeeIin: iin }],
    };
    prisma.person.findFirst.mockResolvedValue(main);
    prisma.person.findMany.mockResolvedValue([imported, main]);
    const otherContract = {
      contractId: '1',
      organization: { id: 'other', name: 'Компания 2' },
      data: { beginDate: '2021-01-01', establishedPost: 'Программист' },
      person: { department: { organizationId: 'other', name: 'Импорт Enbek' } },
    };
    prisma.enbekContract.findMany.mockResolvedValue([
      {
        contractId: '1',
        organization: { id: 'org', name: 'Компания 1' },
        data: { beginDate: '2020-01-01', establishedPost: 'Консультант' },
        person: {
          department: { organizationId: 'org', name: 'Отдел консалтинга' },
        },
      },
      otherContract,
      {
        contractId: '2',
        organization: { id: 'other', name: 'Компания 2' },
        data: {
          beginDate: '2021-01-01',
          endDate: '2021-12-31',
          establishedPost: 'Бывшая должность',
        },
        person: {
          department: { organizationId: 'other', name: 'Бывший отдел' },
        },
      },
    ]);
    const card = await service.findCard('person', {
      userId: 'hr',
      email: 'hr@test.local',
      role: 'HR',
      personId: null,
      departmentId: null,
    });
    expect(card).toMatchObject({
      name: imported.name,
      photo: main.photo,
      contractEmployments: [
        {
          organization: { id: 'org' },
          positions: ['Консультант'],
          departments: ['Отдел консалтинга'],
        },
        {
          organization: { id: 'other' },
          positions: ['Программист'],
          departments: [],
        },
      ],
      enbekContracts: [
        { contractId: '1', organization: { id: 'org' } },
        { contractId: '1', organization: { id: 'other' } },
      ],
    });
    expect(prisma.enbekContract.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { personId: 'person', organizationId: 'org' },
            { personId: 'imported', organizationId: 'other' },
          ],
          employeeIin: iin,
        },
      }),
    );
    prisma.enbekContract.findMany.mockResolvedValueOnce([otherContract]);
    const filteredCard = await service.findCard(
      'person',
      {
        userId: 'hr',
        email: 'hr@test.local',
        role: 'HR',
        personId: null,
        departmentId: null,
      },
      'other',
    );
    expect(
      prisma.enbekContract.findMany.mock.lastCall?.[0].where?.organizationId,
    ).toBe('other');
    expect(filteredCard).toMatchObject({
      name: imported.name,
      photo: main.photo,
      contractEmployments: [
        { organization: { id: 'other' }, positions: ['Программист'] },
      ],
      enbekContracts: [{ contractId: '1', organization: { id: 'other' } }],
    });
  });
  it('intersects the requested card with the employee access scope', async () => {
    await expect(
      service.findOne('other-person', {
        userId: 'user',
        email: 'user@test.local',
        role: 'NONE',
        personId: 'own-person',
        departmentId: null,
      }),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.person.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { AND: [{ id: 'other-person' }, { id: 'own-person' }] },
      }),
    );
  });
  it('allows clearing notes', async () => {
    await service.updateNotes('person', '');
    expect(prisma.dossier.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { notes: '' } }),
    );
  });
  it('does not create a dossier for a missing person', async () => {
    prisma.person.findUnique.mockResolvedValue(null);
    await expect(service.updateNotes('missing', 'Note')).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.dossier.upsert).not.toHaveBeenCalled();
  });
  it.each([
    ['DIRECTOR', true],
    ['DEPUTY', true],
    ['HR', true],
    ['NONE', false],
    ['MANAGER', false],
    ['ACCOUNTING', false],
    ['BRANCH_DIRECTOR', false],
  ] as const)('notes permission for %s is %s', (role, allowed) => {
    const context = {
      getHandler: () =>
        Reflect.get(PeopleController.prototype, 'updateNotes') as () => unknown,
      getClass: () => PeopleController,
      switchToHttp: () => ({
        getRequest: () => ({ user: { role } }),
      }),
    } as unknown as ExecutionContext;
    expect(new RolesGuard(new Reflector()).canActivate(context)).toBe(allowed);
  });
  it('validates note size and type', () => {
    const dto = new UpdatePersonNotesDto();
    dto.notes = 'a'.repeat(10001);
    expect(validateSync(dto)).toHaveLength(1);
    dto.notes = '';
    expect(validateSync(dto)).toHaveLength(0);
  });
});
