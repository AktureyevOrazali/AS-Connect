import { localDay } from './operations.util';

export interface ActionDeadline {
  dueAt?: string;
  dueKind?: 'day' | 'instant';
  actionLabel?: string;
  overdue?: boolean;
  dueToday?: boolean;
}

/** Task/report dates are calendar days; approval deadlines are exact instants. */
export function orderActions<
  T extends ActionDeadline & { id: string; priority: number; date: string },
>(items: T[], now = new Date()) {
  const today = localDay(now);
  return items
    .map((item) => {
      const valid = item.dueAt && Number.isFinite(Date.parse(item.dueAt));
      const dueDay = valid
        ? item.dueKind === 'instant'
          ? localDay(new Date(item.dueAt!))
          : item.dueAt!.slice(0, 10)
        : undefined;
      const overdue =
        !!dueDay &&
        (item.dueKind === 'instant'
          ? Date.parse(item.dueAt!) < now.getTime()
          : dueDay < today);
      return {
        ...item,
        overdue,
        dueToday: !!dueDay && dueDay === today && !overdue,
      };
    })
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        Number(b.dueToday) - Number(a.dueToday) ||
        a.priority - b.priority ||
        (a.dueAt || '9999').localeCompare(b.dueAt || '9999') ||
        a.date.localeCompare(b.date) ||
        a.id.localeCompare(b.id),
    );
}
