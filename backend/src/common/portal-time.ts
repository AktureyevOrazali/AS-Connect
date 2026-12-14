const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Qyzylorda',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function portalCalendarDate(instant = new Date()): string {
  const parts = formatter.formatToParts(instant);
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Convert a portal wall-clock time using the timezone rules of that date. */
export function portalDateTime(day: string, time: string): Date {
  const target = Date.parse(`${day}T${time}:00Z`);
  if (!Number.isFinite(target)) throw new Error('Некорректные дата и время');
  const represented = (instant: Date) => {
    const parts = formatter.formatToParts(instant);
    const part = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
      part('second'),
    );
  };
  let result = new Date(target);
  for (let i = 0; i < 2; i++)
    result = new Date(target - (represented(result) - result.getTime()));
  if (represented(result) !== target)
    throw new Error('Время не существует в часовом поясе портала');
  return result;
}
