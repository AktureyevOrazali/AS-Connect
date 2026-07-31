export function formatDate(value?: string | Date): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatCurrency(value?: number): string {
  if (value === undefined || value === null) return '—';
  return `${value.toLocaleString('ru-RU')} ₸`;
}
