import { TimesheetService } from './timesheet.service';
import { PrismaService } from '../prisma/prisma.service';
describe('Attendance report with raw events and manual records', () => {
  it('recovers attendance from the raw journal without changing a manual timesheet record', async () => {
    const prisma = {
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      document: { findMany: jest.fn().mockResolvedValue([]) },
      employeeSchedule: { findMany: jest.fn().mockResolvedValue([]) },
      timesheetReview: { findMany: jest.fn().mockResolvedValue([]) },
      person: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'p',
            name: 'Анна',
            iin: '123',
            cardNumber: null,
            department: null,
            departmentId: null,
          },
        ]),
      },
      timesheetRecord: {
        findMany: jest.fn().mockResolvedValue([
          {
            personId: 'p',
            date: new Date('2026-10-05T00:00:00Z'),
            source: 'manual',
            arrival: '09:00',
            departure: '18:00',
            comment: 'Ручное исправление',
            hours: 7.5,
          },
        ]),
        update: jest.fn(),
      },
      skudEvent: {
        findMany: jest.fn().mockResolvedValue(
          ['09:00', '12:45', '14:20', '18:00'].map((time) => ({
            employeeId: '123',
            eventDate: new Date('2026-10-05T00:00:00Z'),
            eventTimeOnly: time,
            direction: 'unknown',
            readerName: 'Door',
          })),
        ),
      },
      integrationSettings: {
        findFirst: jest.fn().mockResolvedValue({
          config: { attendanceDirectionMode: 'alternating' },
        }),
      },
      timesheetSettings: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new TimesheetService(prisma as unknown as PrismaService);
    const report = await service.getAttendanceReport({ year: 2026, month: 10 });
    expect(report.days).toHaveLength(1);
    expect(report.days[0]).toMatchObject({
      personName: 'Анна',
      firstEntry: '09:00',
      lastExit: '18:00',
      lunchMin: 60,
      breakMin: 20,
      workedMin: 460,
    });
    expect(prisma.timesheetRecord.update).not.toHaveBeenCalled();
  });
  it('counts arrival up to 09:05 as on-time and arrival from 09:06 as late in attendance report', async () => {
    const makePrisma = (eventTime: string) => ({
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      document: { findMany: jest.fn().mockResolvedValue([]) },
      employeeSchedule: { findMany: jest.fn().mockResolvedValue([]) },
      timesheetReview: { findMany: jest.fn().mockResolvedValue([]) },
      person: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'p',
            name: 'Анна',
            iin: '123',
            cardNumber: null,
            department: null,
            departmentId: null,
          },
        ]),
      },
      timesheetRecord: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
      },
      skudEvent: {
        findMany: jest.fn().mockResolvedValue([
          {
            employeeId: '123',
            eventDate: new Date('2026-10-05T00:00:00Z'),
            eventTimeOnly: eventTime,
            direction: 'unknown',
            readerName: 'Door',
          },
          {
            employeeId: '123',
            eventDate: new Date('2026-10-05T00:00:00Z'),
            eventTimeOnly: '18:00',
            direction: 'unknown',
            readerName: 'Door',
          },
        ]),
      },
      integrationSettings: {
        findFirst: jest.fn().mockResolvedValue({
          config: { attendanceDirectionMode: 'alternating' },
        }),
      },
      timesheetSettings: { findMany: jest.fn().mockResolvedValue([]) },
    });
    const serviceOnTime = new TimesheetService(
      makePrisma('09:05') as unknown as PrismaService,
    );
    const reportOnTime = await serviceOnTime.getAttendanceReport({
      year: 2026,
      month: 10,
    });
    expect(reportOnTime.days[0].flags.some((f) => f.code === 'late')).toBe(
      false,
    );
    const serviceLate = new TimesheetService(
      makePrisma('09:06') as unknown as PrismaService,
    );
    const reportLate = await serviceLate.getAttendanceReport({
      year: 2026,
      month: 10,
    });
    expect(reportLate.days[0].flags.some((f) => f.code === 'late')).toBe(true);
  });
  it('caps credited weekend hours at seven while keeping the monthly norm separate', async () => {
    const prisma = {
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            type: 'HR_CHANGE',
            personId: 'p',
            data: { hrKind: 'VACATION', leaveKind: 'без содержания' },
            startDate: new Date('2026-10-03'),
            endDate: new Date('2026-10-04'),
          },
        ]),
      },
      timesheetSettings: { findFirst: jest.fn().mockResolvedValue(null) },
      employeeSchedule: { findMany: jest.fn().mockResolvedValue([]) },
      person: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'p', name: 'Анна', department: null, departmentId: null },
          ]),
      },
      timesheetRecord: {
        findMany: jest.fn().mockResolvedValue([
          {
            personId: 'p',
            date: new Date('2026-10-03T00:00:00Z'),
            hours: 7.75,
            type: 'work',
          },
        ]),
      },
    };
    const report = await new TimesheetService(
      prisma as unknown as PrismaService,
    ).getSummary({ year: 2026, month: 10 });
    expect(report.organizations[0].totalHours).toBe(7);
    expect(
      report.organizations[0].children[0].children[0].days['2026-10-03'],
    ).toMatchObject({
      hours: 7,
      isWeekend: true,
      absence: 'Отпуск без содержания',
    });
    expect(report.organizations[0].normHours).toBeGreaterThan(0);
  });
});
