import { OperationsService } from './operations.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { TimesheetService } from '../timesheet/timesheet.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Notification read persistence', () => {
  it('keeps an event read after reloading while another user still sees it unread', async () => {
    const reads: { userId: string; eventId: string }[] = [];
    const db = {
      notificationRead: {
        findMany: jest.fn(({ where }: { where: { userId: string } }) =>
          Promise.resolve(reads.filter((row) => row.userId === where.userId)),
        ),
        upsert: jest.fn(
          ({ create }: { create: { userId: string; eventId: string } }) => {
            reads.push(create);
            return Promise.resolve(create);
          },
        ),
      },
      globalTaskAssignment: { findMany: jest.fn().mockResolvedValue([]) },
      globalTask: { findMany: jest.fn().mockResolvedValue([]) },
      advanceExpense: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new OperationsService(
      db as unknown as PrismaService,
      {
        findAll: jest.fn().mockResolvedValue([]),
      } as unknown as DocumentsService,
      {} as TimesheetService,
    );
    jest.spyOn(service, 'attention').mockResolvedValue({
      items: [
        {
          id: 'sign:document:1',
          kind: 'signature',
          title: 'На подпись',
          detail: '',
          href: '/service-docs?document=document',
          priority: 0,
          date: '2026-10-28',
        },
      ],
      checkedAt: new Date().toISOString(),
    });
    const user: RequestUser = {
      userId: 'first',
      email: 'test@local',
      role: 'DIRECTOR',
    };
    expect((await service.notifications(user))[0].read).toBe(false);
    await service.markRead('sign:document:1', user);
    expect((await service.notifications(user))[0].read).toBe(true);
    expect(
      (await service.notifications({ ...user, userId: 'second' }))[0].read,
    ).toBe(false);
    await expect(service.markRead('unavailable', user)).rejects.toThrow(
      'недоступно',
    );
    expect(reads).toHaveLength(1);
  });
});
