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
