export type PlotBar = {
  vals: number[]; esc: number; label: string; start: string; end: string; current: boolean;
  startDate: string; endDate: string;
};
type TaskDate = { dueDate?: string | null; status: string };

export function tasksDueInRange<T extends TaskDate>(tasks: T[], startDate: string, endDate: string) {
  return tasks.filter((task): task is T & { dueDate: string } => {
    const day = task.dueDate?.slice(0, 10);
    return !!day && day >= startDate && day <= endDate;
  });
}

// Group current statuses by deadline; this is workload, never invented event history.
export function workloadBars(tasks: TaskDate[], today: string, weekly = false): PlotBar[] {
  const end = Date.parse(`${today}T12:00:00Z`);
  const day = 86400000;
  const bucketDays = weekly ? 7 : 1;
  const pastBuckets = 14;
  const upcomingBuckets = 7;
  const format = (value: number) => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return Array.from({ length: pastBuckets + upcomingBuckets }, (_, i) => {
    const offset = i - (pastBuckets - 1);
    const last = end + offset * bucketDays * day;
    const first = last - (bucketDays - 1) * day;
    const start = new Date(first).toISOString().slice(0, 10);
    const finish = new Date(last).toISOString().slice(0, 10);
    const rows = tasksDueInRange(tasks, start, finish);
    const vals = [0, 0, 0, 0];
    for (const row of rows) {
      const index = ['Назначено', 'В работе', 'Выполнено'].indexOf(row.status);
      vals[index < 0 ? 3 : index]++;
    }
    const startLabel = format(first);
    const endLabel = format(last);
    return {
      vals,
      esc: rows.filter(task => task.status !== 'Выполнено' && task.dueDate.slice(0, 10) < today).length,
      label: weekly ? `${startLabel} — ${endLabel}` : endLabel,
      start: startLabel,
      end: endLabel,
      startDate: start,
      endDate: finish,
      current: offset === 0,
    };
  });
}
