export type AttendanceDirection = 'entry' | 'exit' | 'unknown';
export interface AttendanceEvent {
  time: string;
  direction: AttendanceDirection;
  device?: string;
}
export interface AttendanceInterval {
  exitTime: string;
  entryTime: string;
  durationMin: number;
  lunchMin: number;
  earlyLunchMin: number;
  breakMin: number;
  lunchExcessMin: number;
  kind: 'lunch' | 'early_lunch' | 'break' | 'outside';
  ongoing?: boolean;
}
export interface AttendanceFlag {
  code: string;
  label: string;
  severity: 'info' | 'warning' | 'critical';
}
export interface AttendanceAnalysis {
  firstEntry: string | null;
  lastExit: string | null;
  firstPass: string | null;
  lastPass: string | null;
  presenceMin: number | null;
  workedMin: number | null;
  lunchMin: number | null;
  breakMin: number | null;
  lunchExcessMin: number | null;
  lateMin: number | null;
  earlyLeaveMin: number | null;
  overtimeMin: number | null;
  status: 'complete' | 'in_progress' | 'review' | 'no_events';
  events: AttendanceEvent[];
  intervals: AttendanceInterval[];
  flags: AttendanceFlag[];
}
export const ATTENDANCE_POLICY = {
  workStart: '09:00',
  lateGraceMin: 5,
  workEnd: '18:00',
  earlyLunchStart: '12:45',
  lunchStart: '13:00',
  lunchEnd: '14:00',
  expectedWorkMin: 480,
  criticalDelayMin: 15,
  criticalBreakMin: 60,
  timeZone: 'Asia/Almaty',
};
export function timeMinutes(time: string): number | null {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!match) return null;
  const h = Number(match[1]),
    m = Number(match[2]),
    s = Number(match[3] || 0);
  return h < 24 && m < 60 && s < 60 ? h * 60 + m + s / 60 : null;
}
const attendanceDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ATTENDANCE_POLICY.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function localAttendanceTime(
  value: string,
): { date: string; time: string } | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = attendanceDateFormatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}:${get('second')}`,
  };
}
const overlap = (a: number, b: number, start: number, end: number) =>
  Math.max(0, Math.min(b, end) - Math.max(a, start));
const round = (value: number) => Math.round(value);

export function analyzeAttendance(
  input: AttendanceEvent[],
  options: {
    date: string;
    now?: Date;
    localNow?: { date: string; time: string };
    isWorking?: boolean;
    directionMode?: 'explicit' | 'alternating';
    plan?: {
      workStart: string;
      workEnd: string;
      lunchStart: string;
      lunchEnd: string;
    };
  },
): AttendanceAnalysis {
  const now =
    options.localNow ??
    localAttendanceTime((options.now || new Date()).toISOString())!;
  const workStart = options.plan ? timeMinutes(options.plan.workStart)! : 540;
  const workEnd = options.plan ? timeMinutes(options.plan.workEnd)! : 1080;
  const lunchStart = options.plan ? timeMinutes(options.plan.lunchStart)! : 780;
  const lunchEnd = options.plan ? timeMinutes(options.plan.lunchEnd)! : 840;
  const earlyLunchStart = options.plan ? lunchStart : 765;
  const today = options.date === now.date;
  const finished =
    options.date < now.date || (today && timeMinutes(now.time)! >= workEnd);
  const cutoff = today ? Math.min(workEnd, timeMinutes(now.time)!) : workEnd;
  const flags: AttendanceFlag[] = [];
  const flag = (
    code: string,
    label: string,
    severity: AttendanceFlag['severity'] = 'warning',
  ) => {
    if (!flags.some((f) => f.code === code))
      flags.push({ code, label, severity });
  };
  const invalid = input.some((e) => timeMinutes(e.time) === null);
  const sorted = input
    .filter((e) => timeMinutes(e.time) !== null)
    .sort((a, b) => timeMinutes(a.time)! - timeMinutes(b.time)!);
  const events: AttendanceEvent[] = [];
  for (const event of sorted) {
    const previous = events.at(-1);
    if (
      previous &&
      previous.direction === event.direction &&
      (previous.time === event.time ||
        (event.direction !== 'unknown' &&
          timeMinutes(event.time)! - timeMinutes(previous.time)! <= 1))
    )
      continue;
    events.push(event);
  }
  if (options.directionMode === 'alternating') {
    events.forEach((event, index) => {
      if (event.direction === 'unknown')
        events[index] = {
          ...event,
          direction: index % 2 === 0 ? 'entry' : 'exit',
        };
    });
  }
  const base: AttendanceAnalysis = {
    firstEntry: events.find((e) => e.direction === 'entry')?.time || null,
    lastExit: events.filter((e) => e.direction === 'exit').at(-1)?.time || null,
    firstPass: events[0]?.time || null,
    lastPass: events.at(-1)?.time || null,
    presenceMin: null,
    workedMin: null,
    lunchMin: null,
    breakMin: null,
    lunchExcessMin: null,
    lateMin: null,
    earlyLeaveMin: null,
    overtimeMin: null,
    status: 'review',
    events,
    intervals: [],
    flags,
  };
  if (invalid) flag('invalid_time', 'Некорректное время прохода');
  if (
    today &&
    events.some(
      (event) => timeMinutes(event.time)! > timeMinutes(now.time)! + 1,
    )
  ) {
    flag('future_event', 'Проходы с будущим временем — проверьте часы СКУД');
  }
  if (!events.length) {
    base.status = 'no_events';
    flag('no_events', 'Нет проходов — требуется проверка', 'info');
    return base;
  }
  if (events.some((e) => e.direction === 'unknown')) {
    flag('unknown_direction', 'СКУД не различает вход и выход');
    return base;
  }
  let entry: AttendanceEvent | null = null,
    pendingExit: AttendanceEvent | null = null;
  const presence: [number, number][] = [];
  for (const event of events) {
    const minute = timeMinutes(event.time)!;
    if (event.direction === 'entry') {
      if (entry) {
        flag('missing_exit', 'Повторный вход без выхода');
        continue;
      }
      if (pendingExit) {
        const exit = timeMinutes(pendingExit.time)!;
        const duration = overlap(exit, minute, workStart, workEnd),
          lunch = overlap(exit, minute, lunchStart, lunchEnd),
          earlyLunch = overlap(exit, minute, earlyLunchStart, lunchStart),
          breaks = duration - lunch - earlyLunch;
        if (minute > exit)
          base.intervals.push({
            exitTime: pendingExit.time,
            entryTime: event.time,
            durationMin: round(duration),
            lunchMin: round(lunch),
            earlyLunchMin: round(earlyLunch),
            breakMin: round(breaks),
            lunchExcessMin: lunch > 0 ? round(breaks) : 0,
            kind:
              lunch > 0
                ? 'lunch'
                : earlyLunch > 0 && breaks === 0
                  ? 'early_lunch'
                  : duration > 0
                    ? 'break'
                    : 'outside',
          });
        pendingExit = null;
      }
      entry = event;
    } else {
      if (!entry) {
        flag('missing_entry', 'Выход без предшествующего входа');
        if (!pendingExit) pendingExit = event;
        continue;
      }
      presence.push([timeMinutes(entry.time)!, minute]);
      entry = null;
      pendingExit = event;
    }
  }
  if (entry && finished) flag('unclosed_day', 'Нет завершающего выхода');
  if (flags.length) {
    if (
      events[0].direction === 'entry' &&
      flags.every((f) => ['unclosed_day', 'missing_exit'].includes(f.code))
    ) {
      base.lateMin =
        options.isWorking === false
          ? 0
          : Math.max(
              0,
              Math.ceil(
                timeMinutes(events[0].time)! -
                  workStart -
                  ATTENDANCE_POLICY.lateGraceMin,
              ),
            );
      if (base.lateMin > 0)
        flag(
          'late',
          `Опоздание: ${base.lateMin} мин`,
          base.lateMin >= 15 ? 'critical' : 'warning',
        );
    }
    return base;
  }
  if (entry && today) presence.push([timeMinutes(entry.time)!, cutoff]);
  if (
    !finished &&
    today &&
    pendingExit &&
    cutoff > timeMinutes(pendingExit.time)!
  ) {
    const exit = timeMinutes(pendingExit.time)!;
    const duration = overlap(exit, cutoff, workStart, workEnd),
      lunch = overlap(exit, cutoff, lunchStart, lunchEnd),
      earlyLunch = overlap(exit, cutoff, earlyLunchStart, lunchStart),
      breaks = duration - lunch - earlyLunch;
    base.intervals.push({
      exitTime: pendingExit.time,
      entryTime: '',
      durationMin: round(duration),
      lunchMin: round(lunch),
      earlyLunchMin: round(earlyLunch),
      breakMin: round(breaks),
      lunchExcessMin: lunch > 0 ? round(breaks) : 0,
      kind:
        lunch > 0
          ? 'lunch'
          : earlyLunch > 0 && breaks === 0
            ? 'early_lunch'
            : 'break',
      ongoing: true,
    });
  }
  base.status = !finished ? 'in_progress' : 'complete';
  base.presenceMin = round(
    presence.reduce(
      (sum, [a, b]) => sum + overlap(a, b, workStart, workEnd),
      0,
    ),
  );
  base.workedMin = round(
    presence.reduce(
      (sum, [a, b]) =>
        sum +
        overlap(a, b, workStart, workEnd) -
        overlap(a, b, lunchStart, lunchEnd),
      0,
    ) +
      base.intervals.reduce((sum, interval) => sum + interval.earlyLunchMin, 0),
  );
  base.overtimeMin = round(
    presence.reduce(
      (sum, [a, b]) =>
        sum + Math.max(0, b - a) - overlap(a, b, workStart, workEnd),
      0,
    ),
  );
  base.lunchMin = base.intervals.reduce((sum, i) => sum + i.lunchMin, 0);
  base.breakMin = base.intervals.reduce((sum, i) => sum + i.breakMin, 0);
  base.lunchExcessMin = base.intervals.reduce(
    (sum, i) => sum + i.lunchExcessMin,
    0,
  );
  const first = timeMinutes(base.firstEntry!)!,
    last = base.lastExit ? timeMinutes(base.lastExit)! : null;
  base.lateMin =
    options.isWorking === false
      ? 0
      : Math.max(
          0,
          Math.ceil(first - workStart - ATTENDANCE_POLICY.lateGraceMin),
        );
  base.earlyLeaveMin =
    finished && last !== null && options.isWorking !== false
      ? Math.max(0, Math.ceil(workEnd - last))
      : 0;
  if (base.lateMin > 0)
    flag(
      'late',
      `Опоздание: ${base.lateMin} мин`,
      base.lateMin >= 15 ? 'critical' : 'warning',
    );
  if (base.earlyLeaveMin)
    flag(
      'early_leave',
      `Ранний уход: ${base.earlyLeaveMin} мин`,
      base.earlyLeaveMin >= 15 ? 'critical' : 'warning',
    );
  if (options.isWorking !== false && base.lunchExcessMin)
    flag(
      'long_lunch',
      `Превышение обеда: ${base.lunchExcessMin} мин`,
      base.lunchExcessMin >= 15 ? 'critical' : 'warning',
    );
  if (options.isWorking !== false && base.breakMin >= 60)
    flag('long_breaks', `Перерывы: ${base.breakMin} мин`, 'critical');
  return base;
}
