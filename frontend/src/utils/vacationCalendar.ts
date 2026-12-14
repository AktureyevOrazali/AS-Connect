import type { Vacation } from '../api/vacations';
export const vacationStatuses = ['Запланирован', 'Подтверждён', 'В отпуске', 'Завершен', 'Отозван'];
export const vacationTone = (status: string) => status === 'Подтверждён' || status === 'В отпуске' ? 'active' : status === 'Завершен' ? 'completed' : status === 'Отозван' ? 'cancelled' : 'planned';
export function monthDays(month: string) {
  const [year, number] = month.split('-').map(Number);
  return Array.from({ length: new Date(Date.UTC(year, number, 0)).getUTCDate() }, (_, index) => {
    const date = new Date(Date.UTC(year, number - 1, index + 1));
    return { day: index + 1, date: date.toISOString().slice(0, 10), weekend: [0, 6].includes(date.getUTCDay()), label: date.toLocaleDateString('ru', { weekday: 'short', timeZone: 'UTC' }) };
  });
}
export function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7);
}
export function vacationLanes(vacations: Vacation[], month: string) {
  const days = monthDays(month), first = days[0].date, last = days[days.length - 1].date;
  const ends: number[] = [];
  return vacations.map(vacation => {
    const start = vacation.startDate.slice(0, 10), end = vacation.endDate.slice(0, 10);
    if (end < start || end < first || start > last) return null;
    return { vacation, start: Number((start < first ? first : start).slice(8, 10)), end: Number((end > last ? last : end).slice(8, 10)) };
  }).filter(item => item !== null).sort((a, b) => a.start - b.start || a.end - b.end).map(item => {
    let lane = ends.findIndex(end => end < item.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = item.end;
    return { ...item, lane };
  });
}
