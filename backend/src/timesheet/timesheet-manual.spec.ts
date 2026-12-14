import { TimesheetService } from './timesheet.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Manual attendance corrections', () => {
  it('marks a corrected automated row as manual so the next SKUD merge preserves it', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'record' });
    const prisma = {
      employeeSchedule: { findUnique: jest.fn().mockResolvedValue(null) },
      timesheetClosure: { findFirst: jest.fn().mockResolvedValue(null) },
      timesheetRecord: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'record',
          source: 'hikcentral',
          date: new Date('2026-10-09'),
        }),
        update,
      },
    };
    const service = new TimesheetService(prisma as unknown as PrismaService);
    await service.updateRecord('record', { hours: 6 });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'record' },
      data: { hours: 6, source: 'manual' },
    });
  });
});
