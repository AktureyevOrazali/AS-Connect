import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import { lockLeadership } from '../users/leadership';

interface CsvPersonRow {
  name: string;
  iin?: string;
  position?: string;
  cardNumber?: string;
  departmentName?: string;
}

@Injectable()
export class PeopleImportService {
  constructor(private readonly prisma: PrismaService) {}

  async importFromCsv(
    csv: string,
    user: RequestUser,
  ): Promise<{ created: number; updated: number; errors: string[] }> {
    const rows = this.parseCsv(csv);
    const result = { created: 0, updated: 0, errors: [] as string[] };

    const tree = await this.prisma.department.findMany({
      select: { id: true, name: true, parentId: true, organizationId: true },
    });
    const allowedIds =
      user.role === 'DIRECTOR' || user.role === 'HR'
        ? null
        : departmentIdsForScope(dataScopeForUser(user), tree);
    const departments = allowedIds
      ? tree.filter(({ id }) => allowedIds.includes(id))
      : tree;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row.name?.trim()) continue;

      try {
        const departmentName = row.departmentName?.trim().toLowerCase();
        const matches = departments.filter(
          ({ name }) => name.trim().toLowerCase() === departmentName,
        );
        if (matches.length !== 1)
          throw new BadRequestException(
            'Укажите однозначное название доступного подразделения',
          );
        const department = matches[0];
        const iin = row.iin?.trim();
        if (iin && !/^\d{12}$/.test(iin))
          throw new BadRequestException('ИИН должен содержать 12 цифр');

        const data = {
          name: row.name.trim(),
          iin: iin || undefined,
          position: row.position?.trim() || undefined,
          cardNumber: row.cardNumber?.trim() || undefined,
        };
        const action = await this.prisma.$transaction(async (tx) => {
          await lockLeadership(tx);
          const people = await tx.person.findMany({
            where: iin
              ? {
                  iin,
                  department: { organizationId: department.organizationId },
                }
              : {
                  departmentId: department.id,
                  name: { equals: data.name, mode: 'insensitive' },
                },
            select: { id: true, departmentId: true },
            take: 2,
          });
          if (people.length > 1)
            throw new BadRequestException(
              'Найдено несколько карточек сотрудника',
            );
          const existing = people[0];
          if (existing) {
            if (allowedIds && !allowedIds.includes(existing.departmentId ?? ''))
              throw new BadRequestException(
                'Карточка находится вне доступного подразделения',
              );
            await tx.person.update({ where: { id: existing.id }, data });
            return 'updated';
          }
          await tx.person.create({
            data: { ...data, departmentId: department.id, hireRequired: true },
          });
          return 'created';
        });
        result[action]++;
      } catch (err: unknown) {
        const message =
          err instanceof BadRequestException
            ? err.message
            : 'Не удалось сохранить карточку';
        result.errors.push(`Строка ${i + 1}: ${message}`);
      }
    }

    return result;
  }

  private parseCsv(csv: string): CsvPersonRow[] {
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

    const nameIdx = this.findIndex(headers, [
      'фио',
      'name',
      'сотрудник',
      'сотрудники',
    ]);
    const iinIdx = this.findIndex(headers, ['иин', 'iin', 'uin']);
    const positionIdx = this.findIndex(headers, [
      'должность',
      'position',
      'должн',
    ]);
    const cardIdx = this.findIndex(headers, [
      'карта',
      'card',
      '№ карты',
      'номер карты',
    ]);
    const departmentIdx = this.findIndex(headers, [
      'подразделение',
      'department',
      'отдел',
    ]);

    if (nameIdx === -1) {
      throw new BadRequestException(
        'В CSV не найдена колонка с ФИО (фио/name/сотрудник)',
      );
    }

    const rows: CsvPersonRow[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = this.splitLine(lines[i], delimiter);
      rows.push({
        name: cells[nameIdx] || '',
        iin: iinIdx >= 0 ? cells[iinIdx] : undefined,
        position: positionIdx >= 0 ? cells[positionIdx] : undefined,
        cardNumber: cardIdx >= 0 ? cells[cardIdx] : undefined,
        departmentName: departmentIdx >= 0 ? cells[departmentIdx] : undefined,
      });
    }
    return rows;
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
