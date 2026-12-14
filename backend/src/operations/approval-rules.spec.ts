/* Jest asymmetric matchers return untyped values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { UserRole } from '@prisma/client';
import { OperationsService } from './operations.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { TimesheetService } from '../timesheet/timesheet.service';
const actor = {
  userId: 'director',
  email: 'test@local',
  role: UserRole.DIRECTOR,
  personId: null,
  departmentId: null,
};
const rule = {
  name: 'Авансы отдела',
  departmentId: 'team',
  documentType: 'ADVANCE' as const,
  approverIds: ['head', 'finance', 'division'],
  minAmount: 0,
  active: true,
};
const db = {
  user: {
    findMany: jest.fn().mockResolvedValue([
      { id: 'head', role: 'MANAGER', person: { departmentId: 'team' } },
      {
        id: 'division',
        role: 'BRANCH_DIRECTOR',
        person: { departmentId: 'parent' },
      },
      { id: 'finance', role: 'ACCOUNTING', person: { departmentId: 'parent' } },
    ]),
  },
  department: {
    findMany: jest.fn().mockResolvedValue([
      { id: 'team', parentId: 'parent', organizationId: 'org' },
      { id: 'parent', parentId: null, organizationId: 'org' },
    ]),
  },
  approvalRule: {
    create: jest.fn().mockResolvedValue(rule),
    update: jest.fn().mockResolvedValue(rule),
  },
};
const service = new OperationsService(
  db as unknown as PrismaService,
  {} as DocumentsService,
  {} as TimesheetService,
);
beforeEach(() => jest.clearAllMocks());
it('creates and edits a valid rule without altering document snapshots', async () => {
  await service.saveRule(rule, actor);
  await service.saveRule(
    { ...rule, id: 'existing', name: 'Изменённый маршрут' },
    actor,
  );
  expect(db.approvalRule.create).toHaveBeenCalledTimes(1);
  expect(db.approvalRule.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'existing' },
      data: expect.objectContaining({ name: 'Изменённый маршрут' }),
    }),
  );
});
it.each(['ADMIN', 'DEPUTY', 'NONE'] as const)(
  'denies %s route editing',
  async (role) => {
    await expect(service.saveRule(rule, { ...actor, role })).rejects.toThrow(
      'Маршруты настраивает директор',
    );
  },
);
it('rejects missing, repeated or reordered stages', async () => {
  for (const approverIds of [
    ['head'],
    ['head', 'head', 'finance'],
    ['division', 'head', 'finance'],
  ])
    await expect(
      service.saveRule({ ...rule, approverIds }, actor),
    ).rejects.toThrow();
});
