/** List views need manual notes and breaks, not another copy of the full SCUD journal. */
export function compactRecord<T extends { comment: string | null }>(
  record: T,
): T {
  if (!record.comment) return record;
  try {
    const detail: unknown = JSON.parse(record.comment);
    if (
      !detail ||
      typeof detail !== 'object' ||
      Array.isArray(detail) ||
      !('attendance' in detail)
    )
      return record;
    const rest = { ...detail } as Record<string, unknown>;
    delete rest.attendance;
    return {
      ...record,
      comment: Object.keys(rest).length ? JSON.stringify(rest) : null,
    };
  } catch {
    return record;
  }
}
