import { PeopleService } from './people.service';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import type { Prisma } from '@prisma/client';

describe('Employee directory payload', () => {
  const user = { id: 'admin', role: 'DIRECTOR' } as RequestUser;

  it.each(['hr-department', null])(
    'gives HR access to the directory and employee cards with department %s',
    async (departmentId) => {
      const hr: RequestUser = {
        userId: 'hr',
        email: 'hr@example.test',
        role: 'HR',
        personId: departmentId ? 'hr-person' : null,
        departmentId,
      };
      const person = {
        id: 'other-person',
        name: 'Сотрудник',
        departmentId: 'other-department',
      };
      const people = {
        findMany: jest
          .fn<Promise<unknown[]>, [Prisma.PersonFindManyArgs]>()
          .mockImplementation(({ select }) =>
            Promise.resolve([
              select?.enbekContracts
                ? { ...person, enbekContracts: [] }
                : person,
            ]),
          ),
        findFirst: jest.fn().mockResolvedValue(person),
      };
      const prisma = {
        person: people,
        $transaction: jest.fn(
          (run: (tx: { person: typeof people }) => unknown) =>
            run({ person: people }),
        ),
      };
      const service = new PeopleService(prisma as unknown as PrismaService);

      for (const status of ['active', 'fired'] as const) {
        await expect(
          service.findPage(hr, { page: 1, limit: 50, status }),
        ).resolves.toMatchObject({ items: [person], total: 1 });
        const filters = people.findMany.mock.calls.flatMap(([args]) =>
          Array.isArray(args.where?.AND) ? [args.where.AND] : [],
        );
        expect(
          filters.some(
            ([scope, state, visibility]) =>
              Object.keys(scope).length === 0 &&
              JSON.stringify(state.status) ===
                JSON.stringify(
                  status === 'fired' ? 'fired' : { not: 'fired' },
                ) &&
              Array.isArray(visibility.OR),
          ),
        ).toBe(true);
      }
      await expect(service.findAll(hr, true)).resolves.toEqual([
        { ...person, iin: null },
      ]);
      const where = people.findMany.mock.lastCall?.[0].where;
      expect(where?.status).toEqual({ not: 'fired' });
      expect(Array.isArray(where?.OR)).toBe(true);
      await expect(service.findCard(person.id, hr)).resolves.toMatchObject({
        ...person,
        iin: null,
        birthDate: null,
      });
      expect(prisma.person.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { AND: [{ id: person.id }, {}] } }),
      );
    },
  );

  it('does not select photo blobs for lightweight name and department lists', async () => {
    const prisma = { person: { findMany: jest.fn().mockResolvedValue([]) } };
    await new PeopleService(prisma as unknown as PrismaService).findAll(
      user,
      true,
    );
    expect(prisma.person.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ omit: { photo: true } }),
    );
  });
  it('retains photos in the original endpoint contract used by the staff page', async () => {
    const person = {
      id: 'p',
      name: 'Сотрудник',
      photo: 'data:image/png;base64,AA',
    };
    const prisma = {
      person: { findMany: jest.fn().mockResolvedValue([person]) },
    };
    expect(
      await new PeopleService(prisma as unknown as PrismaService).findAll(user),
    ).toEqual([{ ...person, iin: null }]);
    expect(prisma.person.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ omit: undefined }),
    );
  });

  it('uses one linked Enbek identity in the employee lists and keeps contract data private', async () => {
    const imported = {
      id: 'imported',
      iin: null,
      department: { organizationId: 'org' },
      enbekContracts: [
        { organizationId: 'org', employeeIin: '960820300000' },
        { organizationId: 'org', employeeIin: '960820300000' },
        { organizationId: 'other', employeeIin: '900101300000' },
      ],
    };
    const people = {
      findMany: jest
        .fn()
        .mockResolvedValue([imported])
        .mockResolvedValueOnce([
          { ...imported, name: 'Имя', createdAt: new Date() },
        ])
        .mockResolvedValueOnce([
          { id: imported.id, department: imported.department },
        ]),
    };
    const prisma = {
      person: people,
      $transaction: jest.fn((run: (tx: { person: typeof people }) => unknown) =>
        run({ person: people }),
      ),
    };
    const service = new PeopleService(prisma as unknown as PrismaService);
    const expected = {
      id: imported.id,
      department: imported.department,
      iin: '960820300000',
    };
    const page = await service.findPage(user, { page: 1, limit: 50 });
    expect(page.items).toEqual([{ ...expected, contractEmployments: [] }]);
    await expect(service.findAll(user)).resolves.toEqual([expected]);
    await expect(service.findAllFired(user)).resolves.toEqual([expected]);
  });

  it('groups active contract positions and departments by employer, including in a filtered directory', async () => {
    const iin = '960820300000';
    const main = {
      id: 'main',
      name: 'Иван Петров',
      iin,
      createdAt: new Date(2020, 0, 1),
      user: { id: 'account' },
      department: { organizationId: 'one' },
      enbekContracts: [],
    };
    const imported = {
      id: 'imported',
      name: 'Петров Иван Сергеевич',
      iin: null,
      createdAt: new Date(2021, 0, 1),
      user: null,
      department: { organizationId: 'two', name: 'Отдел автоматизации' },
      enbekContracts: [
        {
          organizationId: 'two',
          employeeIin: iin,
          organization: { id: 'two', name: 'Работодатель' },
          data: { establishedPost: 'Программист 1С', beginDate: '2025-01-01' },
        },
        {
          organizationId: 'two',
          employeeIin: iin,
          organization: { id: 'two', name: 'Работодатель' },
          data: { establishedPost: 'Бывшая должность', endDate: '2024-12-31' },
        },
      ],
    };
    const otherEmployer = {
      ...imported,
      id: 'another-employment',
      department: { organizationId: 'three', name: 'Импорт Enbek' },
      enbekContracts: [
        {
          organizationId: 'three',
          employeeIin: iin,
          organization: { id: 'three', name: 'Второй работодатель' },
          data: { establishedPost: 'Консультант', beginDate: '2025-01-01' },
        },
      ],
    };
    const person = {
      findMany: jest
        .fn()
        .mockResolvedValueOnce([otherEmployer, imported, main])
        .mockResolvedValueOnce([{ id: imported.id }])
        .mockResolvedValueOnce([{ id: imported.id }])
        .mockResolvedValueOnce([
          { id: imported.id, name: imported.name, photo: null },
        ])
        .mockResolvedValueOnce([{ id: main.id, photo: '/avatar.png' }]),
    };
    const prisma = {
      $transaction: jest.fn((run: (tx: { person: typeof person }) => unknown) =>
        run({ person }),
      ),
    };
    const service = new PeopleService(prisma as unknown as PrismaService);
    await expect(
      service.findPage(user, {
        page: 1,
        limit: 1,
        organizationId: 'two',
        search: 'Программист',
      }),
    ).resolves.toMatchObject({
      total: 1,
      items: [
        {
          id: imported.id,
          profileId: main.id,
          iin,
          displayName: imported.name,
          displayPhoto: '/avatar.png',
          contractEmployments: [
            {
              organization: { id: 'two', name: 'Работодатель' },
              positions: ['Программист 1С'],
              departments: ['Отдел автоматизации'],
            },
          ],
        },
      ],
    });
    expect(person.findMany).toHaveBeenNthCalledWith(3, {
      where: {
        OR: [
          expect.any(Object),
          { AND: [expect.any(Object), { id: { in: [imported.id] } }] },
        ],
      },
      select: { id: true },
    });
    person.findMany
      .mockResolvedValueOnce([otherEmployer, imported, main])
      .mockResolvedValueOnce([{ id: main.id, name: main.name, photo: null }])
      .mockResolvedValueOnce([]);
    await expect(
      service.findPage(user, { page: 1, limit: 1 }),
    ).resolves.toMatchObject({
      total: 1,
      items: [
        {
          contractEmployments: [
            {
              organization: { id: 'three' },
              positions: ['Консультант'],
              departments: [],
            },
            {
              organization: { id: 'two' },
              positions: ['Программист 1С'],
              departments: ['Отдел автоматизации'],
            },
          ],
        },
      ],
    });
    person.findMany
      .mockResolvedValueOnce([imported, main])
      .mockResolvedValueOnce([{ id: main.id }]);
    await expect(
      service.findPage(user, {
        page: 1,
        limit: 1,
        organizationId: 'one',
      }),
    ).resolves.toMatchObject({ total: 0, items: [] });
  });
});
