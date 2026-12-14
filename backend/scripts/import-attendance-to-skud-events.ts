import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface AttendanceRow {
  name: string;
  date: string; // DD.MM.YYYY
  arrival: string; // HH:MM
  departure: string; // HH:MM
  breaksMin: number;
}

function parseDate(value: string): Date | null {
  const parts = value.trim().split(/[.\-/]/);
  if (parts.length !== 3) return null;
  const [day, month, year] = parts.map(Number);
  const date = new Date(year, month - 1, day);
  if (isNaN(date.getTime())) return null;
  return date;
}

function parseTime(value: string): { h: number; m: number } | null {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h, m };
}

function detectDelimiter(line: string): string {
  const counts = {
    ';': (line.match(/;/g) || []).length,
    ',': (line.match(/,/g) || []).length,
    '\t': (line.match(/\t/g) || []).length,
  };
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function splitLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsv(csv: string): AttendanceRow[] {
  const lines = csv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim());
  if (lines.length < 2) return [];

  const delimiter = detectDelimiter(lines[0]);
  const headers = splitLine(lines[0], delimiter).map((h) => h.toLowerCase().trim());

  const nameIdx = headers.findIndex((h) =>
    ['фио', 'name', 'сотрудник', 'personname'].some((v) => h.includes(v)),
  );
  const dateIdx = headers.findIndex((h) =>
    ['дата', 'date'].some((v) => h.includes(v)),
  );
  const arrivalIdx = headers.findIndex((h) =>
    ['приход', 'arrival', 'вход', 'come'].some((v) => h.includes(v)),
  );
  const departureIdx = headers.findIndex((h) =>
    ['уход', 'departure', 'выход', 'leave'].some((v) => h.includes(v)),
  );
  const breaksIdx = headers.findIndex((h) =>
    ['перерыв', 'break', 'обед'].some((v) => h.includes(v)),
  );

  if (nameIdx === -1 || dateIdx === -1 || arrivalIdx === -1) {
    throw new Error('В CSV должны быть колонки: ФИО, Дата, Приход');
  }

  const rows: AttendanceRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = splitLine(lines[i], delimiter);
    rows.push({
      name: cells[nameIdx] || '',
      date: cells[dateIdx] || '',
      arrival: cells[arrivalIdx] || '',
      departure: departureIdx >= 0 ? cells[departureIdx] : '',
      breaksMin: breaksIdx >= 0 ? parseInt(cells[breaksIdx] || '0', 10) || 0 : 0,
    });
  }
  return rows;
}

async function main() {
  const watchPath = path.resolve(process.cwd(), '..', 'tmp_skud', 'processed');
  if (!fs.existsSync(watchPath)) {
    console.error('Папка не найдена:', watchPath);
    process.exit(1);
  }

  const files = fs
    .readdirSync(watchPath)
    .filter((f) => f.toLowerCase().includes('attendance') && f.toLowerCase().endsWith('.csv'))
    .map((f) => path.join(watchPath, f));

  if (files.length === 0) {
    console.log('CSV attendance-файлы не найдены');
    process.exit(0);
  }

  console.log(`Найдено ${files.length} attendance-файлов`);

  const people = await prisma.person.findMany({
    include: { department: true },
  });
  let created = 0;
  let skipped = 0;

  for (const file of files) {
    const csv = fs.readFileSync(file, 'utf-8');
    const rows = parseCsv(csv);
    console.log(`Файл ${path.basename(file)}: ${rows.length} строк`);

    for (const row of rows) {
      const date = parseDate(row.date);
      if (!date) {
        skipped++;
        continue;
      }
      const arrival = parseTime(row.arrival);
      const departure = parseTime(row.departure);
      if (!arrival) {
        skipped++;
        continue;
      }

      const person = people.find(
        (p) => p.name.toLowerCase().trim() === row.name.toLowerCase().trim(),
      );
      if (!person) {
        console.warn('Сотрудник не найден:', row.name);
        skipped++;
        continue;
      }

      const arrivalDateTime = new Date(
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), arrival.h, arrival.m, 0, 0),
      );

      await prisma.skudEvent.create({
        data: {
          employeeId: person.iin || person.cardNumber || person.id,
          personName: person.name,
          cardNo: person.cardNumber || '',
          department: person.department?.name || '',
          eventTime: arrivalDateTime,
          eventDate: date,
          eventTimeOnly: `${String(arrival.h).padStart(2, '0')}:${String(arrival.m).padStart(2, '0')}`,
          direction: 'entry',
          deviceName: 'Турникет',
        },
      });
      created++;

      if (departure) {
        const departureDateTime = new Date(
          Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), departure.h, departure.m, 0, 0),
        );
        await prisma.skudEvent.create({
          data: {
            employeeId: person.iin || person.cardNumber || person.id,
            personName: person.name,
            cardNo: person.cardNumber || '',
            department: person.department?.name || '',
            eventTime: departureDateTime,
            eventDate: date,
            eventTimeOnly: `${String(departure.h).padStart(2, '0')}:${String(departure.m).padStart(2, '0')}`,
            direction: 'exit',
            deviceName: 'Турникет',
          },
        });
        created++;
      }
    }
  }

  console.log(`Готово. Создано событий: ${created}, пропущено: ${skipped}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
