export type ExportCell = string | number | boolean | null | undefined;
export type ExportFormat = 'text' | 'number' | 'integer' | 'money' | 'percent' | 'date' | 'datetime' | 'time';
export interface ExportSheet {
  name: string; columns: string[]; rows: ExportCell[][];
  title?: string;
  description?: string;
  columnFormats?: (ExportFormat | undefined)[];
  columnWidths?: (number | undefined)[];
  freezeColumns?: number;
  rowKinds?: ('data' | 'group' | 'total' | undefined)[];
  autoFilter?: boolean;
}

export const exportTimeZone = 'Asia/Qyzylorda';
export const exportDateTime = (date: Date) => new Intl.DateTimeFormat('ru-RU', { timeZone: exportTimeZone, dateStyle: 'short', timeStyle: 'short' }).format(date);
export const exportFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().replace(/[. ]+$/g, '').slice(0, 180) || 'Отчёт'; // oxlint-disable-line no-control-regex

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createCsv(sheet: ExportSheet): string {
  if (!sheet.columns.length || sheet.rows.some(row => row.length > sheet.columns.length)) throw new Error('Некорректная структура таблицы');
  const cell = (value: ExportCell) => {
    let text = typeof value === 'number' ? Number.isFinite(value) ? String(value).replace('.', ',') : '' : typeof value === 'boolean' ? value ? 'Да' : 'Нет' : String(value ?? '');
    // CSV applications may otherwise execute user-entered text as a formula.
    if (typeof value === 'string' && /^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return '\uFEFF' + [sheet.columns, ...sheet.rows.map(row => sheet.columns.map((_, c) => row[c]))].map(row => row.map(cell).join(';')).join('\r\n');
}

export function exportCsv(sheet: ExportSheet, name: string) {
  downloadBlob(new Blob([createCsv(sheet)], { type: 'text/csv;charset=utf-8' }), `${exportFileName(name)}.csv`);
}

export async function exportExcel(sheets: ExportSheet[], name: string) {
  const { createXlsx } = await import('./xlsxWorkbook');
  const buffer = await createXlsx(sheets.map(sheet => ({ ...sheet, title: sheet.title || (sheet.name === name ? name : `${name} · ${sheet.name}`) })));
  downloadBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${exportFileName(name)}.xlsx`);
}
