import { analyzeAttendance } from './attendance.util';
import {
  attendanceCredit,
  creditedHours,
  normalizeSchedule,
} from './timesheet-credit.util';

describe('Seven-hour administrative timesheet credit', () => {
  it.each([
    ['09:00', '18:00', 7],
    ['10:00', '18:00', 6],
    ['09:00', '17:00', 6],
    ['09:30', '17:30', 6],
    ['08:00', '19:00', 7],
    ['17:00', '18:00', 0],
    ['09:00', '09:00', undefined],
    ['09:00', null, undefined],
    ['bad', '18:00', undefined],
  ])('%s–%s credits %s hours', (arrival, departure, expected) => {
    expect(creditedHours(arrival, departure)).toBe(expected);
  });

  const analyze = (times: string[]) =>
    analyzeAttendance(
      times.map((time) => ({ time, direction: 'unknown' })),
      {
        date: '2026-10-05',
        directionMode: 'alternating',
        now: new Date('2026-10-06T14:00:00Z'),
      },
    );
  it('keeps full credit despite lunch and intermediate breaks', () => {
    const day = analyze(['09:00', '10:00', '10:40', '12:45', '14:20', '18:00']);
    expect(day.breakMin).toBe(60);
    expect(attendanceCredit(day)).toBe(7);
  });
  it('does not invent a final departure for incomplete passes', () => {
    expect(
      attendanceCredit(analyze(['09:00', '12:45', '14:00'])),
    ).toBeUndefined();
  });
  it('does not credit a lunch exit as a completed working day before 18:00', () => {
    const day = analyzeAttendance(
      [
        { time: '09:00', direction: 'entry' },
        { time: '12:45', direction: 'exit' },
      ],
      { date: '2026-10-09', now: new Date('2026-10-09T08:00:00Z') },
    );
    expect(day.status).toBe('in_progress');
    expect(attendanceCredit(day)).toBeUndefined();
  });
  it('sets every working day to seven, including Saturday, preserving metadata', () => {
    expect(
      normalizeSchedule({
        saturday: { isWorking: true, hours: 5 },
        sunday: { isWorking: false, hours: 8 },
        dayStart: '09:00',
      }),
    ).toEqual({
      saturday: { isWorking: true, hours: 7 },
      sunday: { isWorking: false, hours: 0 },
      dayStart: '09:00',
    });
  });
});
