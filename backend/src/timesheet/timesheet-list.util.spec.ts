import { compactRecord } from './timesheet-list.util';
import { TimesheetService } from './timesheet.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Compact timesheet lists', () => {
  const detail = {
    arrival: '09:00',
    departure: '18:00',
    breaks: [{ start: '13:00', end: '14:00', reason: 'Обед' }],
    note: 'Ручное примечание',
    actualHours: 8,
    attendance: { version: 2, events: [{ time: '09:00', direction: 'entry' }] },
  };
  it('keeps manual notes, intervals and credit fields without changing the stored journal', () => {
    const record = {
      id: 'r',
      hours: 7,
      source: 'manual',
      comment: JSON.stringify(detail),
    };
    const compact = compactRecord(record);
    const expected = { ...detail };
    delete (expected as Partial<typeof detail>).attendance;
    expect(JSON.parse(compact.comment)).toEqual(expected);
    expect(compact.hours).toBe(7);
    expect(compact.source).toBe('manual');
    expect(JSON.parse(record.comment)).toEqual(detail);
  });
  it.each([null, '', 'Обычное примечание', '{invalid', '[]', 'null', '123'])(
    'preserves legacy and empty comments: %s',
    (comment) => {
      const record = { comment };
      expect(compactRecord(record)).toBe(record);
    },
  );
  it('returns an empty comment when the journal was the only content', () => {
    expect(
      compactRecord({
        comment: JSON.stringify({ attendance: detail.attendance }),
      }).comment,
    ).toBeNull();
  });
  it('keeps the original list contract by default and only compacts explicit requests', async () => {
    const record = {
      id: 'r',
      personId: 'p',
      date: new Date('2026-08-01'),
      comment: JSON.stringify(detail),
    };
    const prisma = {
      timesheetRecord: { findMany: jest.fn().mockResolvedValue([record]) },
    };
    const service = new TimesheetService(prisma as unknown as PrismaService);
    const full = await service.findRecords({});
    const compact = await service.findRecords({ compact: true });
    expect(full[0].comment).toBe(record.comment);
    expect(JSON.parse(compact[0].comment!)).not.toHaveProperty('attendance');
    expect(prisma.timesheetRecord.findMany).toHaveBeenCalledTimes(2);
  });
});
