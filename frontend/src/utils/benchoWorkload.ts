export type PlotBar = { vals: number[]; esc: number; label: string; short: string };
type TaskDate = { dueDate?: string | null; status: string };

// Group current statuses by deadline; this is workload, never invented event history.
export function workloadBars(tasks: TaskDate[], today: string, weekly = false): PlotBar[] {
  const end = Date.parse(`${today}T12:00:00Z`);
  const day = 86400000;
  return Array.from({ length: 14 }, (_, i) => {
    const last = end - (13 - i) * (weekly ? 7 : 1) * day;
    const first = last - (weekly ? 6 : 0) * day;
    const start = new Date(first).toISOString().slice(0, 10);
    const finish = new Date(last).toISOString().slice(0, 10);
    const rows = tasks.filter(task => task.dueDate && task.dueDate.slice(0, 10) >= start && task.dueDate.slice(0, 10) <= finish);
    const vals = [0, 0, 0, 0];
    for (const row of rows) {
      const index = ['Назначено', 'В работе', 'Выполнено'].indexOf(row.status);
      vals[index < 0 ? 3 : index]++;
    }
    const format = (value: number) => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    return { vals, esc: rows.filter(task => task.status !== 'Выполнено' && task.dueDate!.slice(0, 10) < today).length, label: weekly ? `${format(first)} — ${format(last)}` : format(last), short: format(first) };
  });
}
