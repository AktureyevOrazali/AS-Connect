import { createHash } from 'crypto';
export const localDay = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda' }).format(date);
export const fingerprint = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function attendanceFingerprint(
  day: {
    personId: string;
    date: string;
    events: unknown;
    plan?: unknown;
    absence?: string;
  },
  record?: { id: string; updatedAt?: Date },
) {
  return fingerprint({
    personId: day.personId,
    date: day.date,
    events: day.events,
    plan: day.plan,
    absence: day.absence,
    recordId: record?.id,
    updatedAt: record?.updatedAt?.toISOString(),
  });
}
export function advanceTotals(entries: { kind: string; amount: unknown }[]) {
  const cents = (kind: string) =>
    entries
      .filter((entry) => entry.kind === kind)
      .reduce((sum, entry) => sum + Math.round(Number(entry.amount) * 100), 0);
  const issued = cents('ISSUE'),
    expenses = cents('EXPENSE'),
    returned = cents('RETURN');
  return {
    issued: issued / 100,
    expenses: expenses / 100,
    returned: returned / 100,
    balance: (issued - expenses - returned) / 100,
  };
}
