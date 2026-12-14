import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../auth/guards/roles.guard';
import { TimesheetController } from './timesheet.controller';
import { TimesheetService } from './timesheet.service';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Attendance analytics access', () => {
  const guard = new RolesGuard(new Reflector());
  const allows = (method: keyof TimesheetController, role: string) =>
    guard.canActivate({
      getHandler: () =>
        Reflect.get(TimesheetController.prototype, method) as () => unknown,
      getClass: () => TimesheetController,
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    } as unknown as ExecutionContext);
  it.each(['getAttendanceReport', 'dataStatus'] as const)(
    'allows accounting to read %s, as required by reports:read',
    (method) => {
      expect(allows(method, 'ACCOUNTING')).toBe(true);
      expect(allows(method, 'NONE')).toBe(false);
    },
  );
  it.each([
    'findRecords',
    'getSummary',
    'createBulkRecords',
    'updateRecord',
    'removeRecord',
  ] as const)('does not grant accounting access to %s', (method) => {
    expect(allows(method, 'ACCOUNTING')).toBe(false);
  });
  it.each([
    ['ACCOUNTING', { in: ['own'] }],
    ['MANAGER', { in: ['own'] }],
  ] as const)(
    'preserves the declared data scope for %s',
    async (role, expectedDepartment) => {
      const prisma = {
        department: {
          findMany: jest.fn().mockResolvedValue([
            { id: 'own', parentId: null },
            { id: 'other', parentId: null },
          ]),
        },
        person: {
          findMany: jest
            .fn<Promise<never[]>, [unknown]>()
            .mockResolvedValue([]),
        },
        timesheetRecord: { findMany: jest.fn().mockResolvedValue([]) },
        skudEvent: { findMany: jest.fn().mockResolvedValue([]) },
        integrationSettings: { findFirst: jest.fn().mockResolvedValue(null) },
        timesheetSettings: { findMany: jest.fn().mockResolvedValue([]) },
        employeeSchedule: { findMany: jest.fn().mockResolvedValue([]) },
        timesheetReview: { findMany: jest.fn().mockResolvedValue([]) },
        vacation: { findMany: jest.fn().mockResolvedValue([]) },
        document: { findMany: jest.fn().mockResolvedValue([]) },
      };
      await new TimesheetService(
        prisma as unknown as PrismaService,
      ).getAttendanceReport({ year: 2026, month: 8, departmentId: 'other' }, {
        userId: 'a',
        role,
        personId: null,
        departmentId: 'own',
      } as RequestUser);
      const query = prisma.person.findMany.mock.calls[0][0] as {
        where: { departmentId: { in: string[] } };
      };
      expect(query.where.departmentId).toEqual(expectedDepartment);
    },
  );
});
