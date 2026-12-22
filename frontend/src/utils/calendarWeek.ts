export const earliestDay = '1900-01-01';
export const latestDay = '2100-12-31';

export function dateAt(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

export function shiftDay(day: string, offset: number) {
  const date = dateAt(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function mondayOf(day: string) {
  return shiftDay(day, -((dateAt(day).getUTCDay() + 6) % 7));
}
