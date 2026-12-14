import {
  analyzeAttendance,
  localAttendanceTime,
  type AttendanceEvent,
} from './attendance.util';
const now = new Date('2026-10-07T07:00:00Z');
const options = {
  date: '2026-10-06',
  now,
  directionMode: 'alternating' as const,
};
const passes = (...times: string[]): AttendanceEvent[] =>
  times.map((time) => ({ time, direction: 'unknown' }));
describe('Attendance policy 09:00–18:00, lunch 13:00–14:00, early exit from 12:45', () => {
  it.each([
    ['12:45', '14:00', 60, 15, 0, 480],
    ['13:00', '14:00', 60, 0, 0, 480],
    ['12:45', '12:55', 0, 10, 0, 480],
    ['12:44', '14:00', 60, 15, 1, 479],
    ['12:45', '14:20', 60, 15, 20, 460],
  ])(
    'splits %s–%s into lunch, permitted early exit and breaks',
    (exit, entry, lunch, early, breaks, worked) => {
      const day = analyzeAttendance(
        passes('09:00', exit, entry, '18:00'),
        options,
      );
      expect(day).toMatchObject({
        lunchMin: lunch,
        breakMin: breaks,
        workedMin: worked,
      });
      expect(day.intervals[0].earlyLunchMin).toBe(early);
    },
  );
  it('keeps a current early lunch exit exempt before 13:00', () => {
    const day = analyzeAttendance(passes('09:00', '12:45'), {
      ...options,
      now: new Date('2026-10-06T07:50:00Z'),
    });
    expect(day).toMatchObject({ lunchMin: 0, breakMin: 0, workedMin: 230 });
    expect(day.intervals[0]).toMatchObject({
      kind: 'early_lunch',
      earlyLunchMin: 5,
      ongoing: true,
    });
  });
  it('counts a full working day with lunch once', () => {
    const day = analyzeAttendance(
      passes('09:00', '12:45', '14:00', '18:00'),
      options,
    );
    expect(day).toMatchObject({
      firstEntry: '09:00',
      lastExit: '18:00',
      workedMin: 480,
      lunchMin: 60,
      breakMin: 0,
      lateMin: 0,
      earlyLeaveMin: 0,
      status: 'complete',
    });
    expect(day.flags).toEqual([]);
  });
  it('counts lunch overruns as breaks without double subtraction', () => {
    const day = analyzeAttendance(
      passes('09:00', '12:45', '14:20', '18:00'),
      options,
    );
    expect(day).toMatchObject({
      lunchMin: 60,
      lunchExcessMin: 20,
      breakMin: 20,
      workedMin: 460,
    });
    expect(day.flags).toContainEqual(
      expect.objectContaining({ code: 'long_lunch', severity: 'critical' }),
    );
  });
  it('clips absences to working hours and splits both sides of lunch', () => {
    const day = analyzeAttendance(
      passes('08:50', '10:00', '10:20', '12:30', '14:20', '18:10'),
      options,
    );
    expect(day).toMatchObject({
      lunchMin: 60,
      breakMin: 55,
      lunchExcessMin: 35,
      workedMin: 425,
      overtimeMin: 20,
    });
  });
  it('adds several short breaks', () => {
    expect(
      analyzeAttendance(
        passes('09:00', '10:00', '10:10', '15:00', '15:20', '18:00'),
        options,
      ).breakMin,
    ).toBe(30);
  });
  it('deducts the standard lunch window even if there was no gate exit', () => {
    expect(analyzeAttendance(passes('09:00', '18:00'), options).workedMin).toBe(
      480,
    );
  });
  it('detects late arrival and early departure', () => {
    expect(analyzeAttendance(passes('09:20', '17:40'), options)).toMatchObject({
      lateMin: 15,
      earlyLeaveMin: 20,
      workedMin: 440,
    });
  });
  it('starts counting lateness after 09:05', () => {
    const day = analyzeAttendance(passes('09:05', '18:00'), options);
    expect(day.flags.some((f) => f.code === 'late')).toBe(false);
    expect(day.lateMin).toBe(0);
  });
  it('marks check-in from 09:06 onward as late', () => {
    const day = analyzeAttendance(passes('09:06', '18:00'), options);
    expect(day.flags).toContainEqual(
      expect.objectContaining({ code: 'late', severity: 'warning' }),
    );
    expect(day.lateMin).toBe(1);
  });
  it('never assigns directions without the configured alternating rule', () => {
    expect(
      analyzeAttendance(passes('09:00', '18:00'), {
        ...options,
        directionMode: 'explicit',
      }),
    ).toMatchObject({ status: 'review', workedMin: null, lateMin: null });
  });
  it('removes exact duplicates without disturbing alternation', () => {
    expect(
      analyzeAttendance(
        passes('09:00', '09:00', '12:45', '14:00', '18:00'),
        options,
      ).workedMin,
    ).toBe(480);
  });
  it('marks odd completed days as incomplete, not a confirmed violation', () => {
    expect(
      analyzeAttendance(passes('09:00', '12:45', '14:00'), options),
    ).toMatchObject({
      status: 'review',
      workedMin: null,
      lateMin: 0,
      earlyLeaveMin: null,
    });
  });
  it('keeps current days provisional and does not report an early departure', () => {
    expect(
      analyzeAttendance(passes('09:00'), {
        ...options,
        now: new Date('2026-10-06T06:00:00Z'),
      }),
    ).toMatchObject({
      status: 'in_progress',
      workedMin: 120,
      earlyLeaveMin: 0,
    });
  });
  it('tracks a currently open daytime absence', () => {
    expect(
      analyzeAttendance(passes('09:00', '10:00'), {
        ...options,
        now: new Date('2026-10-06T06:00:00Z'),
      }),
    ).toMatchObject({
      status: 'in_progress',
      workedMin: 60,
      breakMin: 60,
      earlyLeaveMin: 0,
    });
  });
  it('does not report lateness on a nonworking day', () => {
    expect(
      analyzeAttendance(passes('10:00', '17:00'), {
        ...options,
        isWorking: false,
      }).flags,
    ).toEqual([]);
  });
  it('flags a missing entry rather than inventing hours', () => {
    expect(
      analyzeAttendance([{ time: '18:00', direction: 'exit' }], options)
        .workedMin,
    ).toBeNull();
  });
  it('returns no-events rather than declaring an absence', () => {
    expect(analyzeAttendance([], options)).toMatchObject({
      status: 'no_events',
      workedMin: null,
    });
  });
  it('converts dates in the site timezone, independently of the computer timezone', () => {
    expect(localAttendanceTime('2026-10-05T23:30:00Z')).toEqual({
      date: '2026-10-06',
      time: '04:30:00',
    });
  });
  it('still detects late arrival when the final exit is missing', () => {
    expect(analyzeAttendance(passes('09:20'), options)).toMatchObject({
      status: 'review',
      lateMin: 15,
      workedMin: null,
    });
  });
  it('does not count future-timestamp events as worked time', () => {
    expect(
      analyzeAttendance(passes('09:00', '18:00'), {
        ...options,
        now: new Date('2026-10-06T06:00:00Z'),
      }),
    ).toMatchObject({ status: 'review', workedMin: null });
  });
});
