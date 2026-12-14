import { creditedHours } from './timesheet-credit.util';
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import { portalDateTime } from '../common/portal-time';

interface CsvTimesheetRow {
  name: string;
  date: string; // YYYY-MM-DD
  arrival: string; // HH:MM
  departure: string; // HH:MM
  breaksMin?: number;
}

@Injectable()
export class TimesheetImportService {
  constructor(private readonly prisma: PrismaService) {}

  async importFromCsv(
    csv: string,
  ): Promise<{ created: number; updated: number; errors: string[] }> {
    const rows = this.parseCsv(csv);
    const result = { created: 0, updated: 0, errors: [] as string[] };

    const people = await this.prisma.person.findMany();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.name?.trim() || !row.date || !row.arrival) continue;

      try {
        const person = people.find(
          (p) => p.name.toLowerCase().trim() === row.name.toLowerCase().trim(),
        );
        if (!person) {
          result.errors.push(
            `Строка ${i + 1}: сотрудник "${row.name}" не найден`,
          );
          continue;
        }

        const date = this.parseDate(row.date);
        if (!date) {
          result.errors.push(`Строка ${i + 1}: неверная дата "${row.date}"`);
          continue;
        }

        const arrival = this.parseTime(row.arrival);
        const departure = row.departure ? this.parseTime(row.departure) : null;
        if (!arrival) {
          result.errors.push(
            `Строка ${i + 1}: неверное время прихода "${row.arrival}"`,
          );
          continue;
        }
        if (row.departure && !departure)
          throw new BadRequestException('Неверное время ухода');
        if (
          row.breaksMin !== undefined &&
          (!Number.isFinite(row.breaksMin) || row.breaksMin < 0)
        )
          throw new BadRequestException('Некорректная длительность перерыва');

        const breaksMin = row.breaksMin ?? 0;
        const plan = await this.prisma.employeeSchedule.findUnique({
          where: { personId_date: { personId: person.id, date } },
        });
        const hours =
          creditedHours(arrival, departure, plan || undefined) ?? null;

        const data = {
          personId: person.id,
          departmentId: person.departmentId,
          date,
          arrival,
          departure,
          breaks: breaksMin,
          hours,
          source: 'CSV',
        };

        const updated = await this.prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + person.id + ':' + date.toISOString().slice(0, 10)}))`;
          const existing = await tx.timesheetRecord.findFirst({
            where: {
              personId: person.id,
              date: { gte: date, lt: new Date(date.getTime() + 86400000) },
            },
            orderBy: { updatedAt: 'desc' },
          });
          if (existing) {
            await tx.timesheetRecord.update({
              where: { id: existing.id },
              data,
            });
          } else {
            await tx.timesheetRecord.create({ data });
          }

          // Дублируем attendance-события в skud_events, чтобы "Загрузить из СКУД"
          // могла агрегировать их наряду с событиями из HikCentral.
          await this.upsertSkudEvent(tx, {
            person,
            date,
            time: arrival,
            direction: 'entry',
          });
          if (departure) {
            await this.upsertSkudEvent(tx, {
              person,
              date,
              time: departure,
              direction: 'exit',
            });
          }
          return !!existing;
        });
        if (updated) result.updated++;
        else result.created++;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        result.errors.push(`Строка ${i + 1}: ${message}`);
      }
    }

    return result;
  }

  private async upsertSkudEvent(
    db: Prisma.TransactionClient,
    {
      person,
      date,
      time,
      direction,
    }: {
      person: {
        id: string;
        iin: string | null;
        cardNumber: string | null;
        name: string;
        departmentId: string | null;
      };
      date: Date;
      time: string;
      direction: 'entry' | 'exit';
    },
  ): Promise<void> {
    const [hours, minutes] = time.split(':').map(Number);
    const eventTimeOnly = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    const eventTime = portalDateTime(
      date.toISOString().slice(0, 10),
      eventTimeOnly,
    );

    const existing = await db.skudEvent.findFirst({
      where: {
        employeeId: person.iin || person.cardNumber || person.id,
        eventDate: date,
        eventTimeOnly,
        direction,
      },
    });

    if (existing) return;

    const department = person.departmentId
      ? await db.department.findUnique({
          where: { id: person.departmentId },
          select: { name: true },
        })
      : null;

    await db.skudEvent.create({
      data: {
        employeeId: person.iin || person.cardNumber || person.id,
        personName: person.name,
        cardNo: person.cardNumber || '',
        department: department?.name || '',
        eventTime,
        eventDate: date,
        eventTimeOnly,
        direction,
        deviceName: 'Турникет',
      },
    });
  }

  private parseCsv(csv: string): CsvTimesheetRow[] {
    const lines = csv
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line) => line.trim());
    if (lines.length < 2) return [];

    const delimiter = this.detectDelimiter(lines[0]);
    const headers = this.splitLine(lines[0], delimiter).map((h) =>
      h.toLowerCase().trim(),
    );

    const nameIdx = this.findIndex(headers, ['фио', 'name', 'сотрудник']);
    const dateIdx = this.findIndex(headers, ['дата', 'date']);
    const arrivalIdx = this.findIndex(headers, [
      'приход',
      'arrival',
      'вход',
      'come',
    ]);
    const departureIdx = this.findIndex(headers, [
      'уход',
      'departure',
      'выход',
      'leave',
    ]);
    const breaksIdx = this.findIndex(headers, ['перерыв', 'break', 'обед']);

    if (nameIdx === -1 || dateIdx === -1 || arrivalIdx === -1) {
      throw new BadRequestException(
        'В CSV должны быть колонки: ФИО, Дата, Приход (Уход опционально)',
      );
    }

    const rows: CsvTimesheetRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = this.splitLine(lines[i], delimiter);
      rows.push({
        name: cells[nameIdx] || '',
        date: cells[dateIdx] || '',
        arrival: cells[arrivalIdx] || '',
        departure: departureIdx >= 0 ? cells[departureIdx] : '',
        breaksMin:
          breaksIdx >= 0 ? parseInt(cells[breaksIdx] || '0', 10) || 0 : 0,
      });
    }
    return rows;
  }

  private parseDate(value: string): Date | null {
    // DD.MM.YYYY or YYYY-MM-DD
    const parts = value.trim().split(/[.\-/]/);
    if (parts.length !== 3) return null;
    let day: number, month: number, year: number;
    if (parts[2].length === 4) {
      [day, month, year] = parts.map(Number);
    } else if (parts[0].length === 4) {
      [year, month, day] = parts.map(Number);
    } else {
      return null;
    }
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      isNaN(date.getTime()) ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    )
      return null;
    return date;
  }

  private parseTime(value: string): string | null {
    const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const hours = parseInt(match[1], 10);
    const minutes = parseInt(match[2], 10);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }

  private detectDelimiter(line: string): string {
    const counts = {
      ';': (line.match(/;/g) || []).length,
      ',': (line.match(/,/g) || []).length,
      '\t': (line.match(/\t/g) || []).length,
    };
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  private splitLine(line: string, delimiter: string): string[] {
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

  private findIndex(headers: string[], variants: string[]): number {
    for (const variant of variants) {
      const idx = headers.findIndex((h) => h.includes(variant.toLowerCase()));
      if (idx !== -1) return idx;
    }
    return -1;
  }
}
