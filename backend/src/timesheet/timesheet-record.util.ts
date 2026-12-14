/** One employee-day is one timesheet entry. Preserve manual corrections and choose the latest version. */
export function canonicalRecords<
  T extends {
    personId: string;
    date: Date;
    source?: string | null;
    updatedAt?: Date;
    comment?: string | null;
    id?: string;
  },
>(records: T[]): T[] {
  const days = new Map<string, T>();
  for (const record of records) {
    const key = `${record.personId}#${record.date.toISOString().slice(0, 10)}`;
    const previous = days.get(key);
    const manual = record.source !== 'hikcentral';
    const previousManual = previous?.source !== 'hikcentral';
    if (
      !previous ||
      (manual && !previousManual) ||
      (manual === previousManual &&
        ((record.updatedAt?.getTime() || 0) >
          (previous.updatedAt?.getTime() || 0) ||
          ((record.updatedAt?.getTime() || 0) ===
            (previous.updatedAt?.getTime() || 0) &&
            (record.id || '') > (previous.id || ''))))
    )
      days.set(key, record);
  }
  return [...days.values()];
}
