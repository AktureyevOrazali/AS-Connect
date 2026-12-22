/* Jest asymmetric matchers intentionally return untyped matcher values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { stat } from 'fs/promises';
import { submissionContextIssues } from './submission-checks';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

jest.mock('fs/promises', () => ({ stat: jest.fn() }));
describe('Submission contextual checks', () => {
  const user: RequestUser = {
    userId: 'author',
    role: 'NONE',
    personId: 'person',
    departmentId: 'department',
    email: 'test@local',
  };
  const doc = {
    id: 'doc',
    personId: 'person',
    person: { name: 'Сотрудник' },
    type: 'LEAVE',
    data: { kind: 'отпуск' },
    startDate: new Date('2026-11-09'),
    endDate: new Date('2026-11-10'),
    lines: [],
    attachments: [],
  };
  const db = {
    vacation: { findMany: jest.fn() },
    document: { findMany: jest.fn() },
    person: { findMany: jest.fn() },
  };
  beforeEach(() => {
    jest.clearAllMocks();
    db.vacation.findMany.mockResolvedValue([]);
    db.document.findMany.mockResolvedValue([]);
  });
  it('checks confirmed periods including every hour of the final day', async () => {
    db.vacation.findMany.mockResolvedValue([
      { startDate: doc.startDate, endDate: doc.endDate },
    ]);
    expect(
      await submissionContextIssues(db as unknown as PrismaService, doc, user),
    ).toEqual([expect.objectContaining({ code: 'date.conflict' })]);
    expect(db.vacation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ['В отпуске', 'Завершен'] },
          startDate: { lt: new Date('2026-11-11') },
        }),
      }),
    );
  });
  it('does not access unsafe paths and reports missing files without throwing', async () => {
    jest.mocked(stat).mockRejectedValue(new Error('missing'));
    const issues = await submissionContextIssues(
      db as unknown as PrismaService,
      {
        ...doc,
        attachments: [
          {
            fileName: '../file',
            path: '/uploads/../file',
            originalName: 'unsafe',
          },
          {
            fileName: 'missing.pdf',
            path: '/uploads/missing.pdf',
            originalName: 'Счёт',
          },
        ],
      },
      user,
    );
    expect(issues).toEqual([
      expect.objectContaining({
        code: 'attachment.unavailable',
        field: 'attachments',
      }),
    ]);
    expect(stat).toHaveBeenCalledTimes(1);
  });
  it('blocks hidden trip participants outside an employee’s scope', async () => {
    db.person.findMany.mockResolvedValue([{ id: 'person' }]);
    const issues = await submissionContextIssues(
      db as unknown as PrismaService,
      { ...doc, type: 'TRIP', data: { employees: [{ personId: 'other' }] } },
      user,
    );
    expect(issues[0].code).toBe('trip.people.scope');
    expect(db.document.findMany).not.toHaveBeenCalled();
  });
  it('searches signed group trips for secondary participants', async () => {
    await submissionContextIssues(db as unknown as PrismaService, doc, user);
    expect(db.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { not: doc.id },
          status: 'Подписан',
          signing: { verifiedAt: { not: null } },
          OR: expect.arrayContaining([
            {
              type: 'TRIP',
              data: {
                path: ['employees'],
                array_contains: [{ personId: 'person' }],
              },
            },
          ]),
        }),
      }),
    );
  });

  it('treats a signed vacation order as the confirmed period', async () => {
    db.document.findMany.mockResolvedValue([
      { type: 'LEAVE', data: { kind: 'отпуск' } },
    ]);
    expect(
      await submissionContextIssues(db as unknown as PrismaService, doc, user),
    ).toEqual([]);
    db.document.findMany.mockResolvedValue([
      {
        type: 'HR_CHANGE',
        data: { hrKind: 'VACATION' },
        startDate: doc.startDate,
        endDate: doc.endDate,
      },
    ]);
    expect(
      await submissionContextIssues(db as unknown as PrismaService, doc, user),
    ).toEqual([expect.objectContaining({ code: 'date.conflict' })]);
  });
});
