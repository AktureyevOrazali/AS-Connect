import { PlanningService } from './planning.service';
import { PrismaService } from '../prisma/prisma.service';
import { OperationsService } from './operations.service';
import { DocumentsService } from '../documents/documents.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { SignatureVerifierService } from '../documents/signature-verifier.service';

describe('Personal calendar isolation', () => {
  it('keeps directors in their own calendar and selects only their task assignments', async () => {
    const findMany = jest
      .fn<Promise<unknown[]>, [unknown]>()
      .mockResolvedValue([
        {
          id: 'task',
          title: 'Mine',
          dueDate: new Date('2026-11-05'),
          assignments: [{ status: 'В работе' }],
        },
      ]);
    const service = new PlanningService(
      { globalTask: { findMany } } as unknown as PrismaService,
      {} as OperationsService,
      {} as DocumentsService,
      {} as SignatureVerifierService,
    );
    const schedules = jest.spyOn(service, 'schedules').mockResolvedValue({
      people: [],
      plans: [],
      calendar: [],
      absences: [],
      canManage: false,
    });
    const user: RequestUser = {
      userId: 'director',
      email: 'director@test.local',
      role: 'DIRECTOR',
      personId: 'my-person',
      departmentId: 'dept',
    };
    const result = await service.myCalendar('2026-11', user);
    expect(schedules).toHaveBeenCalledWith('2026-11', {
      ...user,
      role: 'NONE',
    });
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({
      where: {
        OR: [
          { assignments: { some: { personId: 'my-person' } } },
          { selfAssigned: true, creatorId: 'director' },
        ],
        dueDate: { gte: new Date('2026-11-01'), lt: new Date('2026-12-01') },
      },
      select: {
        assignments: {
          where: { personId: 'my-person' },
          select: { status: true },
        },
      },
    });
    expect(result.tasks[0].status).toBe('В работе');
    expect(result.tasks[0]).not.toHaveProperty('assignments');
  });
});

describe('Linked calendar events', () => {
  const userId = 'employee';
  const firstDay = new Date('2026-12-17');
  const nextDay = new Date('2026-12-18');

  function setup() {
    const root = {
      id: 'root',
      title: 'Подготовка',
      day: firstDay,
      startMinute: 540,
      endMinute: 600,
      revision: 1,
      predecessorId: null,
    };
    const second = {
      id: 'second',
      title: 'Проверка',
      day: firstDay,
      startMinute: 630,
      endMinute: 690,
      revision: 2,
      predecessorId: root.id,
    };
    const third = {
      id: 'third',
      title: 'Согласование',
      day: nextDay,
      startMinute: 720,
      endMinute: 780,
      revision: 3,
      predecessorId: second.id,
    };
    const update = jest.fn().mockResolvedValue({});
    const tx = {
      $queryRaw: jest.fn(),
      calendarEvent: {
        findFirst: jest.fn().mockResolvedValue(root),
        findMany: jest.fn().mockResolvedValue([third, second]),
        update,
      },
    };
    const db = {
      $transaction: (write: (client: typeof tx) => unknown) => write(tx),
    };
    const service = new PlanningService(
      db as unknown as PrismaService,
      {} as OperationsService,
      {} as DocumentsService,
      {} as SignatureVerifierService,
    );
    const draft = {
      title: root.title,
      day: '2026-12-17',
      startMinute: root.startMinute,
      endMinute: 630,
      revision: root.revision,
    };
    return { service, update, root, second, third, draft };
  }

  it('shifts direct and indirect followers by the change in their predecessor’s end time', async () => {
    const { service, update, root, second, third, draft } = setup();
    await service.updateCalendarEvent(root.id, draft, userId);
    expect(update).toHaveBeenCalledTimes(3);
    expect(update).toHaveBeenNthCalledWith(2, {
      where: { id: second.id },
      data: {
        day: firstDay,
        startMinute: 660,
        endMinute: 720,
        revision: { increment: 1 },
      },
    });
    expect(update).toHaveBeenNthCalledWith(3, {
      where: { id: third.id },
      data: {
        day: nextDay,
        startMinute: 750,
        endMinute: 810,
        revision: { increment: 1 },
      },
    });
  });

  it('rejects a chain that crosses midnight before writing any event', async () => {
    const { service, update, root, draft } = setup();
    await expect(
      service.updateCalendarEvent(
        root.id,
        { ...draft, startMinute: 1230, endMinute: 1290 },
        userId,
      ),
    ).rejects.toThrow('выйдет за пределы суток');
    expect(update).not.toHaveBeenCalled();
  });

  it('rejects undo after a follower has been edited', async () => {
    const { service, update, root, second, third, draft } = setup();
    await expect(
      service.updateCalendarEvent(
        root.id,
        {
          ...draft,
          expectedFollowers: [
            { id: second.id, revision: second.revision - 1 },
            { id: third.id, revision: third.revision },
          ],
        },
        userId,
      ),
    ).rejects.toThrow('Цепочка событий изменилась');
    expect(update).not.toHaveBeenCalled();
  });
});
