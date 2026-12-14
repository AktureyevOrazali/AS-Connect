type History = Record<string, unknown>;
export interface MetricStep {
  position: number;
  userId: string;
  user: { name: string };
  state: string;
  startedAt: Date | null;
  dueAt: Date | null;
  signedAt: Date | null;
}
const record = (value: unknown): History =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as History)
    : {};
const date = (value: unknown): Date | null => {
  if (typeof value !== 'string') return null;
  const result = new Date(value);
  return Number.isFinite(result.getTime()) ? result : null;
};

/** Reconstruct earlier attempts from the immutable submission/decision history, never from current users. */
export function approvalMetricRows(
  history: unknown,
  current: MetricStep[],
  status: string,
  approverId: string | null,
  now: number,
) {
  const entries = Array.isArray(history) ? history.map(record) : [];
  const starts = entries.flatMap((entry, index) =>
    entry.action === 'Отправлено на подпись' ? [index] : [],
  );
  const attempt = Math.max(1, starts.length);
  const latest = starts.length ? entries.slice(starts.at(-1)! + 1) : entries;
  const rejection = latest.find((entry) => entry.action === 'Отклонено');
  const rejectedAt = date(rejection?.date);
  const rows = current.map((step) => {
    const active =
      status === 'На подпись' &&
      approverId === step.userId &&
      step.state === 'pending';
    const end =
      step.signedAt || (step.state === 'rejected' ? rejectedAt : null);
    const elapsedHours =
      step.startedAt && (end || active)
        ? Math.max(
            0,
            Math.round(
              ((end?.getTime() ?? now) - step.startedAt.getTime()) / 360000,
            ) / 10,
          )
        : null;
    return {
      ...step,
      name: step.user.name,
      attempt,
      state:
        step.state === 'pending' && status === 'Отклонено'
          ? 'cancelled'
          : step.state,
      endedAt: end,
      elapsedHours,
      current: active,
      overdue: active && !!step.dueAt && step.dueAt.getTime() < now,
    };
  });
  const previous: typeof rows = [];
  for (let i = 0; i < starts.length - 1; i++) {
    const submission = entries[starts[i]],
      decisions = entries.slice(starts[i] + 1, starts[i + 1]);
    // Older records without a full route expose only the decisions actually stored.
    const route: History[] = Array.isArray(submission.route)
      ? submission.route.map(record)
      : decisions
          .filter(
            (e) => e.action === 'Подписано ЭЦП' || e.action === 'Отклонено',
          )
          .map((e) => ({
            position: e.step,
            userId: record(e.actingFor).id || e.userId,
            name: record(e.actingFor).name || e.user,
          }));
    let startedAt = date(submission.date);
    const returned = decisions.some((e) => e.action === 'Отклонено');
    for (const [index, person] of route.entries()) {
      const position =
        typeof person.position === 'number' ? person.position : index + 1;
      if (typeof person.userId !== 'string' || typeof person.name !== 'string')
        continue;
      const decision = decisions.find(
        (e) =>
          (e.action === 'Подписано ЭЦП' || e.action === 'Отклонено') &&
          (e.step === position ||
            (e.step === undefined && e.userId === person.userId)),
      );
      const end = date(decision?.date);
      const signed = decision?.action === 'Подписано ЭЦП';
      const state = signed
        ? 'signed'
        : decision?.action === 'Отклонено'
          ? 'rejected'
          : returned
            ? 'cancelled'
            : 'superseded';
      const days =
        typeof person.days === 'number' && person.days > 0 ? person.days : null;
      previous.push({
        position,
        userId: person.userId,
        user: { name: person.name },
        name: person.name,
        state,
        attempt: i + 1,
        startedAt,
        dueAt:
          startedAt && days
            ? new Date(startedAt.getTime() + days * 86400000)
            : null,
        signedAt: signed ? end : null,
        endedAt: end,
        elapsedHours:
          startedAt && end
            ? Math.max(
                0,
                Math.round((end.getTime() - startedAt.getTime()) / 360000) / 10,
              )
            : null,
        current: false,
        overdue: false,
      });
      startedAt = signed ? end : null;
    }
  }
  return [...previous, ...rows];
}
