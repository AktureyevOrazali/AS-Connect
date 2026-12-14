import { approvalMetricRows, type MetricStep } from './approval-metrics';
const at = (hour: number) => new Date(Date.UTC(2026, 10, 12, hour));
const step: MetricStep = {
  position: 1,
  userId: 'manager',
  user: { name: 'Head' },
  state: 'rejected',
  startedAt: at(1),
  dueAt: at(5),
  signedAt: null,
};
describe('Approval attempt metrics', () => {
  it('stops rejected durations at the return rather than the current clock', () => {
    const history = [
      { action: 'Отправлено на подпись', date: at(1).toISOString() },
      { action: 'Отклонено', date: at(3).toISOString(), step: 1 },
    ];
    const a = approvalMetricRows(
      history,
      [step],
      'Отклонено',
      'manager',
      at(9).getTime(),
    );
    const b = approvalMetricRows(
      history,
      [step],
      'Отклонено',
      'manager',
      at(12).getTime(),
    );
    expect(a[0]).toMatchObject({
      elapsedHours: 2,
      current: false,
      overdue: false,
    });
    expect(b[0].elapsedHours).toBe(2);
  });
  it('keeps previous attempts, cancelled downstream stages and unique attempt numbers', () => {
    const history = [
      {
        action: 'Отправлено на подпись',
        date: at(1).toISOString(),
        route: [
          { position: 1, userId: 'manager', name: 'Head', days: 1 },
          { position: 2, userId: 'director', name: 'Director' },
        ],
      },
      { action: 'Отклонено', date: at(3).toISOString(), step: 1 },
      { action: 'Отправлено на подпись', date: at(4).toISOString() },
    ];
    const rows = approvalMetricRows(
      history,
      [{ ...step, state: 'pending', startedAt: at(4) }],
      'На подпись',
      'manager',
      at(6).getTime(),
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      attempt: 1,
      state: 'rejected',
      elapsedHours: 2,
    });
    expect(rows[1]).toMatchObject({
      attempt: 1,
      state: 'cancelled',
      startedAt: null,
      elapsedHours: null,
    });
    expect(rows[2]).toMatchObject({
      attempt: 2,
      state: 'pending',
      elapsedHours: 2,
      current: true,
    });
  });
  it('does not fabricate rejection timestamps or route participants for old records', () => {
    expect(
      approvalMetricRows([], [step], 'Отклонено', 'manager', at(9).getTime())[0]
        .elapsedHours,
    ).toBeNull();
  });
});
