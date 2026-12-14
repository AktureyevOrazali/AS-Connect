import { OperationsService } from './operations.service';
import { ForbiddenException } from '@nestjs/common';
import { orderActions } from './attention.util';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { TimesheetService } from '../timesheet/timesheet.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Personal action queue', () => {
  const user: RequestUser = {
    userId: 'user',
    personId: 'person',
    role: 'NONE',
    email: 'test@local',
  };
  const db = {
    globalTask: { findMany: jest.fn() },
    advanceExpense: { findMany: jest.fn() },
  };
  const documents = { findAll: jest.fn() };
  const service = new OperationsService(
    db as unknown as PrismaService,
    documents as unknown as DocumentsService,
    {} as TimesheetService,
  );
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-09T12:00:00Z'));
    jest.clearAllMocks();
    db.globalTask.findMany.mockResolvedValue([]);
    db.advanceExpense.findMany.mockResolvedValue([]);
    documents.findAll.mockResolvedValue([]);
    jest.spyOn(service, 'advances').mockResolvedValue([]);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('keeps personal actions available when attendance scope is unavailable', async () => {
    const reviews = jest
      .spyOn(service, 'reviews')
      .mockRejectedValue(new ForbiddenException('No department'));
    db.globalTask.findMany.mockResolvedValue([
      {
        id: 'own',
        title: 'Own task',
        createdAt: new Date(),
        dueDate: null,
        assignments: [],
      },
    ]);
    const queue = await service.attention({
      ...user,
      role: 'MANAGER',
      departmentId: null,
    });
    expect(queue.items).toEqual([expect.objectContaining({ id: 'task:own' })]);
    expect(reviews).toHaveBeenCalled();
  });

  it('does not request attendance for the technical administrator', async () => {
    const reviews = jest.spyOn(service, 'reviews');
    await service.attention({ ...user, role: 'ADMIN' });
    expect(reviews).not.toHaveBeenCalled();
  });

  it('propagates attendance storage failures', async () => {
    jest
      .spyOn(service, 'reviews')
      .mockRejectedValue(new Error('Database failure'));
    await expect(
      service.attention({ ...user, role: 'DIRECTOR' }),
    ).rejects.toThrow('Database failure');
  });

  it('includes upcoming and undated personal assignments, not just overdue ones', async () => {
    const task = {
      title: 'Задача',
      createdAt: new Date('2026-11-01'),
      assignments: [{ status: 'Назначено' }],
    };
    db.globalTask.findMany.mockResolvedValue([
      { ...task, id: 'no-deadline', dueDate: null },
      { ...task, id: 'later', dueDate: new Date('2026-11-15') },
      {
        ...task,
        id: 'late',
        dueDate: new Date('2026-11-08'),
        assignments: [{ status: 'В работе' }],
      },
    ]);
    const { items } = await service.attention(user);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      id: 'task-overdue:late',
      overdue: true,
      actionLabel: 'Продолжить задачу',
    });
    expect(items.find((item) => item.id === 'task:no-deadline')).toMatchObject({
      overdue: false,
      actionLabel: 'Начать задачу',
    });
    expect(db.globalTask.findMany).toHaveBeenCalledWith({
      where: {
        OR: [
          {
            assignments: {
              some: { personId: user.personId, status: { not: 'Выполнено' } },
            },
          },
          {
            selfAssigned: true,
            creatorId: user.userId,
            status: { not: 'Выполнено' },
          },
        ],
      },
      include: { assignments: { where: { personId: user.personId } } },
    });
  });

  it('shows only the current signer and uses the active step deadline', async () => {
    const doc = {
      id: 'doc',
      subject: 'Заявка',
      status: 'На подпись',
      stage: 2,
      author: { name: 'Автор' },
      authorId: 'author',
      approverId: user.userId,
      submittedAt: new Date('2026-11-08'),
      approvalSteps: [
        {
          userId: user.userId,
          state: 'pending',
          dueAt: new Date('2026-11-09T11:59:00Z'),
        },
      ],
    };
    documents.findAll.mockResolvedValue([
      doc,
      { ...doc, id: 'other', approverId: 'other-user' },
    ]);
    const { items } = await service.attention(user);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'signature',
      overdue: true,
      dueKind: 'instant',
      actionLabel: 'Рассмотреть и подписать',
    });
  });

  it('does not expose expense review actions to employees', async () => {
    db.advanceExpense.findMany.mockResolvedValue([
      {
        id: 'claim',
        documentId: 'doc',
        amount: 100,
        note: 'Расход',
        createdAt: new Date(),
      },
    ]);
    expect((await service.attention(user)).items).toEqual([]);
    const result = await service.attention({ ...user, role: 'ACCOUNTING' });
    expect(result.items[0]).toMatchObject({
      actionLabel: 'Проверить расход',
      href: '/advance-ledger?document=doc',
    });
  });

  it('shows personal advance reports before the deadline, hides unrelated and fully pending reports', async () => {
    const advance = {
      balance: 100,
      document: {
        id: 'own',
        authorId: user.userId,
        personId: user.personId,
        subject: 'Аванс',
        endDate: new Date('2026-11-15'),
        createdAt: new Date('2026-11-01'),
      },
    };
    jest.spyOn(service, 'advances').mockResolvedValue([
      advance,
      {
        ...advance,
        document: {
          ...advance.document,
          id: 'other',
          authorId: 'other',
          personId: 'other',
        },
      },
    ] as unknown as Awaited<ReturnType<OperationsService['advances']>>);
    const { items } = await service.attention(user);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'advance',
      actionLabel: 'Подать авансовый отчёт',
      overdue: false,
      href: '/my-advance-reports?document=own',
    });
    db.advanceExpense.findMany.mockResolvedValue([
      { id: 'claim', documentId: 'own', amount: 100, createdAt: new Date() },
    ]);
    expect((await service.attention(user)).items).toHaveLength(0);
  });

  it('distinguishes calendar-day deadlines from exact instants at the local midnight boundary', () => {
    const now = new Date('2026-11-09T19:01:00Z'); // Nov 10, 00:01 in Qyzylorda.
    const base = { priority: 1, date: '2026-11-01' };
    const result = orderActions(
      [
        {
          ...base,
          id: 'today',
          dueAt: '2026-11-10T00:00:00Z',
          dueKind: 'day' as const,
        },
        {
          ...base,
          id: 'late-day',
          dueAt: '2026-11-09T00:00:00Z',
          dueKind: 'day' as const,
        },
        {
          ...base,
          id: 'late-instant',
          dueAt: '2026-11-09T19:00:00Z',
          dueKind: 'instant' as const,
        },
        { ...base, id: 'none' },
      ],
      now,
    );
    expect(
      result
        .filter((item) => item.overdue)
        .map((item) => item.id)
        .sort(),
    ).toEqual(['late-day', 'late-instant']);
    expect(result.find((item) => item.id === 'today')).toMatchObject({
      dueToday: true,
      overdue: false,
    });
    expect(result.at(-1)?.id).toBe('none');
  });
});
