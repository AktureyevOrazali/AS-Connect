import JSZip from 'jszip';
import { exportDateTime, exportTimeZone, type ExportCell, type ExportFormat, type ExportSheet } from './tableExport.ts';

// The portal exports values and simple tables, not an Excel editor. Keep the
// SpreadsheetML writer limited to this contract; ExcelJS remains a test reader.
// oxlint-disable-next-line no-control-regex -- XML 1.0 cannot contain these control characters.
const xml = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const text = (value: ExportCell) => xml(String(value ?? '').slice(0, 32767).replace(/_x[0-9a-f]{4}_/gi, match => `_x005F_${match.slice(1)}`));
const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}

function printTitles(sheet: ExportSheet, name: string): string {
  const prefix = `'${name.replace(/'/g, "''")}'!`;
  const frozen = Math.max(0, Math.min(sheet.columns.length - 1, Math.floor(sheet.freezeColumns || 0)));
  return prefix + '$1:$4' + (frozen ? `,${prefix}$A:$${columnName(frozen - 1)}` : '');
}

const formats: Record<ExportFormat, string> = {
  text: '@', number: '#,##0.00;[Red](#,##0.00);0.00', integer: '#,##0;[Red](#,##0);0',
  money: '#,##0.00 "₸";[Red](#,##0.00) "₸";0.00 "₸"', percent: '0.0"%"',
  date: 'dd.mm.yyyy', datetime: 'dd.mm.yyyy hh:mm', time: 'hh:mm',
};
const formatNames = Object.keys(formats) as ExportFormat[];
const styleIndex = (kind: number, format: ExportFormat) => 4 + kind * formatNames.length + formatNames.indexOf(format);

function inferFormat(label: string): ExportFormat {
  if (/₸|сумма|оклад|бонус|выдано|расходы|возвращено|остаток|запрошено|лимит/i.test(label)) return 'money';
  if (/%/.test(label)) return 'percent';
  if (/ИИН|БИН|карта|номер|код/i.test(label)) return 'text';
  if (/мин|дней|сотрудников|опозданий|ранних уходов|незакрытых|ожидают|просрочены|версия/i.test(label)) return 'integer';
  return 'number';
}

function displayValue(value: ExportCell, format: ExportFormat): string {
  if (value == null || typeof value === 'number' && !Number.isFinite(value)) return '';
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет';
  if (typeof value === 'number' && format !== 'text') return value.toLocaleString('ru-RU', { minimumFractionDigits: ['money', 'number'].includes(format) ? 2 : format === 'percent' ? 1 : 0, maximumFractionDigits: ['money', 'number'].includes(format) ? 2 : format === 'percent' ? 1 : 0 }) + (format === 'money' ? ' ₸' : format === 'percent' ? '%' : '');
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && format !== 'text') return '00.00.0000 00:00';
  return String(value);
}

function dateValue(value: string, format: ExportFormat): number | null {
  if (format === 'time') {
    const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    return match && +match[1] < 24 && +match[2] < 60 && +(match[3] || 0) < 60 ? (+match[1] * 3600 + +match[2] * 60 + +(match[3] || 0)) / 86400 : null;
  }
  if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.slice(0, 10) && value.length === 10) return null;
  let wallTime = Date.UTC(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10));
  if (format === 'datetime') {
    const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: exportTimeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(parsed);
    const part = (name: string) => Number(parts.find(p => p.type === name)?.value);
    wallTime = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'));
  }
  return (wallTime - Date.UTC(1899, 11, 30)) / 86400000;
}

function valueFormat(value: ExportCell, requested: ExportFormat): ExportFormat {
  if (['text', 'date', 'datetime', 'time'].includes(requested)) return requested;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value)) return value.length === 10 ? 'date' : 'datetime';
  if (typeof value === 'string' && /^\d{2}:\d{2}(?::\d{2})?$/.test(value)) return 'time';
  return typeof value === 'string' || typeof value === 'boolean' ? 'text' : requested;
}

function cell(value: ExportCell, address: string, style: number, strings: Map<string, number>): string {
  const attributes = `r="${address}" s="${style}"`;
  if (value == null || typeof value === 'number' && !Number.isFinite(value)) return `<c ${attributes}/>`;
  if (typeof value === 'number' && Number.isFinite(value)) return `<c ${attributes}><v>${value}</v></c>`;
  if (typeof value === 'boolean') value = value ? 'Да' : 'Нет';
  // Shared strings cannot execute user text as formulas and round-trip through
  // Excel readers that do not decode escapes inside inlineStr cells.
  const escaped = text(value);
  if (!strings.has(escaped)) strings.set(escaped, strings.size);
  return `<c ${attributes} t="s"><v>${strings.get(escaped)}</v></c>`;
}

export async function createXlsx(sheets: ExportSheet[]): Promise<ArrayBuffer> {
  if (!sheets.length) throw new Error('Нет листов для экспорта');
  const zip = new JSZip();
  const strings = new Map<string, number>();
  const used = new Set<string>();
  const names = sheets.map((sheet, i) => {
    if (!sheet.columns.length || sheet.columns.length > 16384 || sheet.rows.length > 1048572 || sheet.rows.some(row => row.length > sheet.columns.length)) throw new Error('Размер таблицы не соответствует формату Excel');
    // oxlint-disable-next-line no-control-regex -- Worksheet names cannot contain control characters.
    const base = sheet.name.replace(/[[\]:*?/\\\u0000-\u001F]/g, ' ').trim().replace(/^'+|'+$/g, '') || `Лист ${i + 1}`;
    let name = base.slice(0, 31).replace(/'+$/g, '');
    for (let suffix = 2; used.has(name.toLocaleLowerCase('ru')); suffix++) {
      const ending = ` (${suffix})`;
      name = base.slice(0, 31 - ending.length) + ending;
    }
    used.add(name.toLocaleLowerCase('ru'));
    return name;
  });
  zip.file('[Content_Types].xml', declaration + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  zip.file('_rels/.rels', declaration + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file('xl/workbook.xml', declaration + `<workbook xmlns="${ns}" xmlns:r="${rel}"><bookViews><workbookView/></bookViews><sheets>${names.map((name, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((sheet, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(printTitles(sheet, names[i]))}</definedName><definedName name="_xlnm.Print_Area" localSheetId="${i}">${xml(`'${names[i].replace(/'/g, "''")}'!$A$1:$${columnName(sheet.columns.length - 1)}$${sheet.rows.length + 4}`)}</definedName>`).join('')}</definedNames></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', declaration + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="strings" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="styles" Type="${rel}/styles" Target="styles.xml"/></Relationships>`);
  const xf = (font: number, fill: number, format = 0, border = 0) => `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${font === 1 ? 'center' : format > 164 ? 'right' : 'left'}" vertical="center" wrapText="1"/></xf>`;
  zip.file('xl/styles.xml', declaration + `<styleSheet xmlns="${ns}"><numFmts count="${formatNames.length}">${formatNames.map((name, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(formats[name])}"/>`).join('')}</numFmts><fonts count="5"><font><sz val="11"/><color rgb="FF243746"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF173D4D"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF576D78"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF173D4D"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['173D4D','F2F7F8','E1EDF0','CCE4E7'].map(color => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="hair"><color rgb="FFD9E4E8"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${4 + 4 * formatNames.length}">${xf(0, 0)}${xf(1, 2)}${xf(2, 0)}${xf(3, 0)}${[0, 1, 2, 3].flatMap(kind => formatNames.map((_, i) => xf(kind > 1 ? 4 : 0, kind === 0 ? 0 : kind + 2, 164 + i, 1))).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);

  sheets.forEach((sheet, i) => {
    const lastColumn = columnName(sheet.columns.length - 1);
    const last = `${lastColumn}${sheet.rows.length + 4}`;
    const widths = sheet.columns.map((label, c) => Math.min(70, Math.max(6, sheet.columnWidths?.[c] ?? Math.max(14, Math.min(36, label.length + 3), ...sheet.rows.slice(0, 500).map(row => Math.min(48, displayValue(row[c], sheet.columnFormats?.[c] || inferFormat(label)).split('\n').reduce((max, line) => Math.max(max, line.length), 0) + 2))))));
    const cols = widths.map((width, c) => `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`).join('');
    const wide = widths.reduce((sum, width) => sum + width, 0) > 210;
    const rowHeight = (values: ExportCell[], min: number) => Math.min(409, Math.max(min, ...values.map((v, c) => String(v ?? '').split('\n').reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / Math.max(1, widths[c] - 2))), 0) * 15 + 10)));
    const banner = (value: string, row: number, style: number, min: number) => `<row r="${row}" ht="${Math.min(409, Math.max(min, Math.ceil(value.length / Math.max(1, widths.reduce((a, b) => a + b, 0) - 2)) * (style === 2 ? 24 : 15) + 10))}" customHeight="1">${cell(value, `A${row}`, style, strings)}</row>`;
    const created = exportDateTime(new Date());
    const top = banner(sheet.title || sheet.name, 1, 2, 36) + banner(`AS-Connect · Сформировано ${created} · ${exportTimeZone} · Строк: ${sheet.rows.length}`, 2, 3, 26) + banner(sheet.description || 'Данные с учётом выбранных на странице фильтров.', 3, 3, 26);
    const headers = `<row r="4" ht="${rowHeight(sheet.columns, 38)}" customHeight="1">${sheet.columns.map((label, c) => cell(label, `${columnName(c)}4`, 1, strings)).join('')}</row>`;
    const rows = sheet.rows.map((values, r) => {
      const kind = sheet.rowKinds?.[r] === 'total' ? 3 : sheet.rowKinds?.[r] === 'group' ? 2 : r % 2;
      return `<row r="${r + 5}" ht="${rowHeight(values.map((v, c) => displayValue(v, sheet.columnFormats?.[c] || inferFormat(sheet.columns[c]))), 26)}" customHeight="1">${sheet.columns.map((label, c) => {
        let value = values[c];
        const format = valueFormat(value, sheet.columnFormats?.[c] || inferFormat(label));
        if (typeof value === 'string' && ['date', 'datetime', 'time'].includes(format)) value = dateValue(value, format) ?? value;
        if (format === 'text' && typeof value === 'number') value = String(value);
        return cell(value, `${columnName(c)}${r + 5}`, styleIndex(kind, format), strings);
      }).join('')}</row>`;
    }).join('');
    const frozen = Math.max(0, Math.min(sheet.columns.length - 1, Math.floor(sheet.freezeColumns || 0)));
    const pane = frozen ? 'bottomRight' : 'bottomLeft';
    let filterRows = sheet.rows.length;
    while (filterRows > 0 && sheet.rowKinds?.[filterRows - 1] === 'total') filterRows--;
    zip.file(`xl/worksheets/sheet${i + 1}.xml`, declaration + `<worksheet xmlns="${ns}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ${frozen ? `xSplit="${frozen}" ` : ''}ySplit="4" topLeftCell="${columnName(frozen)}5" activePane="${pane}" state="frozen"/><selection pane="${pane}" activeCell="${columnName(frozen)}5" sqref="${columnName(frozen)}5"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="26"/><cols>${cols}</cols><sheetData>${top}${headers}${rows}</sheetData>${sheet.autoFilter === false ? '' : `<autoFilter ref="A4:${lastColumn}${filterRows + 4}"/>`}${sheet.columns.length > 1 ? `<mergeCells count="3">${[1, 2, 3].map(row => `<mergeCell ref="A${row}:${lastColumn}${row}"/>`).join('')}</mergeCells>` : ''}<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="${wide || sheet.columns.length > 15 ? 8 : 9}" orientation="${sheet.columns.length > 5 ? 'landscape' : 'portrait'}" fitToWidth="${wide ? 0 : 1}" fitToHeight="0" scale="100"/><headerFooter><oddFooter>&amp;L${xml('AS-Connect · ' + names[i])}&amp;RСтраница &amp;P из &amp;N</oddFooter></headerFooter></worksheet>`);
  });
  zip.file('xl/sharedStrings.xml', declaration + `<sst xmlns="${ns}" uniqueCount="${strings.size}">${[...strings.keys()].map(value => `<si><t xml:space="preserve">${value}</t></si>`).join('')}</sst>`);
  return zip.generateAsync({type: 'arraybuffer', compression: 'DEFLATE', compressionOptions: {level: 6}});
}
