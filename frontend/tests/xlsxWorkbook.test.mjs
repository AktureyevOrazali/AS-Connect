import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createXlsx } from '../src/utils/xlsxWorkbook.ts';

test('an independent Excel reader opens exported values, styles, frozen rows and filters', async () => {
  const bytes = await createXlsx([{name:'Отчёт',columns:['Текст','Сумма','Готово'],rows:[[' <Аванс & чек> ',250000.5,true],['=HYPERLINK("bad")',-5,false],['_x0041_\u0000',null,undefined]]}]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(bytes));
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('A5').value, ' <Аванс & чек> ');
  assert.equal(sheet.getCell('B5').value, 250000.5);
  assert.equal(sheet.getCell('C5').value, 'Да');
  assert.equal(sheet.getCell('A6').value, '=HYPERLINK("bad")');
  assert.equal(sheet.getCell('A6').formula, undefined);
  assert.equal(sheet.getCell('A7').value, '_x0041_');
  assert.equal(sheet.getCell('A4').font.bold, true);
  assert.equal(sheet.getCell('A4').fill.fgColor.argb, 'FF173D4D');
  assert.equal(sheet.views[0].state, 'frozen');
  assert.equal(sheet.views[0].ySplit, 4);
  assert.equal(sheet.autoFilter, 'A4:C7');
});

test('sheet names are valid, bounded and unique; columns after Z are preserved', async () => {
  const sheet = {name:'Повтор:/[]?*'.repeat(5),columns:Array.from({length:28},(_,i)=>`Колонка ${i}`),rows:[Array.from({length:28},(_,i)=>i)]};
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await createXlsx([sheet,sheet,{name:'',columns:['Заголовок'],rows:[]}])));
  assert.equal(workbook.worksheets.length, 3);
  assert.notEqual(workbook.worksheets[0].name, workbook.worksheets[1].name);
  assert.ok(workbook.worksheets.every(s=>s.name.length<=31 && !/[[\]:*?/\\]/.test(s.name)));
  assert.equal(workbook.worksheets[0].getCell('AB5').value, 27);
  assert.equal(workbook.worksheets[2].getCell('A4').value, 'Заголовок');
});

test('dates, local timestamps, times, percentages and identifiers retain their Excel types and print layout', async () => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await createXlsx([{
    name: "Отчёт 'октябрь'", title: 'Посещаемость · октябрь', description: 'Фильтр: производство', freezeColumns: 2,
    columns: ['ИИН', 'Дата', 'Создан', 'Вход', 'Сумма, ₸', 'Опозданий, %', 'Часы'],
    rows: [['001234567890', '2026-10-23', '2026-10-22T22:30:00Z', '08:30', 1250.75, 12.5, 7.333333], ['Итого', null, null, null, 1250.75, null, NaN]], rowKinds: ['data', 'total'],
  }])));
  const sheet = workbook.worksheets[0];
  assert.equal(sheet.getCell('A5').value, '001234567890');
  assert.equal(sheet.getCell('B5').value.toISOString(), '2026-10-23T00:00:00.000Z');
  assert.equal(sheet.getCell('C5').value.toISOString(), '2026-10-23T03:30:00.000Z');
  assert.equal(sheet.getCell('D5').numFmt, 'hh:mm');
  assert.ok(sheet.getCell('E5').numFmt.includes('₸'));
  assert.equal(sheet.getCell('F5').value, 12.5);
  assert.equal(sheet.getCell('F5').numFmt, '0.0"%"');
  assert.equal(sheet.getCell('G5').value, 7.333333);
  assert.equal(sheet.getCell('G6').value, null);
  assert.equal(sheet.autoFilter, 'A4:G5');
  assert.equal(sheet.getCell('A6').font.bold, true);
  assert.equal(sheet.views[0].xSplit, 2);
  assert.equal(sheet.pageSetup.orientation, 'landscape');
  assert.equal(sheet.pageSetup.fitToWidth, 1);
  assert.equal(sheet.pageSetup.printTitlesRow, '1:4');
  assert.equal(sheet.pageSetup.printTitlesColumn, 'A:B');
  assert.match(sheet.pageSetup.printArea, /A1:G6/);
});

test('wide calendar reports print across pages at a readable size and repeat identifying columns', async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(Buffer.from(await createXlsx([{name:'Табель', columns:Array.from({length:37}, (_,i)=>`Колонка ${i}`), columnWidths:Array(37).fill(14), freezeColumns:3, rows:[Array(37).fill(7.123456)]}])));
  const sheet = book.worksheets[0];
  assert.equal(sheet.pageSetup.fitToWidth, 0);
  assert.equal(sheet.pageSetup.scale, 100);
  assert.equal(sheet.pageSetup.printTitlesColumn, 'A:C');
  assert.equal(sheet.pageSetup.paperSize, 8);
  assert.equal(sheet.getCell('D5').value, 7.123456);
  assert.ok(sheet.getCell('D5').numFmt.includes('0.00'));
  assert.equal(sheet.getRow(5).height, 26);
});

test('invalid empty exports fail clearly instead of downloading a broken workbook', async () => {
  await assert.rejects(createXlsx([]), /Нет листов/);
  await assert.rejects(createXlsx([{name:'Лист',columns:[],rows:[]}]), /Размер таблицы/);
});
