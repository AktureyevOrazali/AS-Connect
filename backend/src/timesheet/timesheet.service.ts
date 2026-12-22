import { normalizeSchedule } from './timesheet-credit.util';
import { confirmedAbsences } from './confirmed-absence.util';
import {
  unpaidVacationAbsence,
  vacationAbsence,
} from '../vacations/vacation-order';
import { canonicalRecords } from './timesheet-record.util';
import { compactRecord } from './timesheet-list.util';
import { attendanceFingerprint } from '../operations/operations.util';
import {
  analyzeAttendance,
  ATTENDANCE_POLICY,
  localAttendanceTime,
  type AttendanceEvent,
} from './attendance.util';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma, TimesheetRecord, TimesheetSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';

const EXCLUDED_FROM_TIMESHEET_DEPARTMENTS = ['Арендаторы'];
const vacationRecordTypes = new Set([
  'vacation',
  'отпуск',
  'отпуск без содержания',
]);
const isVacationRecordType = (type?: string | null) =>
  vacationRecordTypes.has(type?.trim().toLowerCase() ?? '');
import { CreateTimesheetSettingsDto } from './dto/create-timesheet-settings.dto';
import { UpdateTimesheetSettingsDto } from './dto/update-timesheet-settings.dto';
import { CreateTimesheetRecordDto } from './dto/create-timesheet-record.dto';
import { UpdateTimesheetRecordDto } from './dto/update-timesheet-record.dto';
import { getKazakhstanHolidays } from './timesheet-holidays.util';
import {
  ReportCacheService,
  reportKey,
  type ReportFilters,
} from '../common/report-cache.service';

export interface TimesheetDayInfo {
  hours: number;
  actualHours: number;
  type?: string;
  absence?: string;
  isWorking: boolean;
  isHoliday: boolean;
  isWeekend: boolean;
  isTransfer?: boolean;
}

export interface TimesheetSummaryNode {
  id: string;
  name: string;
  type: 'organization' | 'department' | 'person';
  totalDays: number;
  totalHours: number;
  normHours: number;
  days: Record<string, TimesheetDayInfo>;
  children: TimesheetSummaryNode[];
}

export interface BreakInterval {
  exitTime: string;
  entryTime: string;
  durationMin: number;
  lunchOverlapMin: number;
  countedMin: number;
}

export interface BreakDayReport {
  personId: string;
  personName: string;
  departmentName: string;
  date: string;
  intervals: BreakInterval[];
  totalMin: number;
  countedMin: number;
  breakCount: number;
}

export interface BreaksReport {
  year: number;
  month: number;
  days: BreakDayReport[];
  monthTotalMin: number;
  monthCountedMin: number;
}

@Injectable()
export class TimesheetService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly reportCache?: ReportCacheService,
  ) {}

  private async scopedDepartmentIds(
    user?: RequestUser,
  ): Promise<readonly string[] | null> {
    if (!user) return null;
    const scope = dataScopeForUser(user);
    if (scope.kind === 'company') return null;
    if (scope.kind !== 'department' && scope.kind !== 'organization') return [];
    const tree = await this.prisma.department.findMany({
      select: { id: true, parentId: true, organizationId: true },
    });
    return departmentIdsForScope(scope, tree) || [];
  }

  async assertMonthOpen(date: Date, departmentId?: string | null) {
    const closed = await this.prisma.timesheetClosure.findFirst({
      where: {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        status: 'closed',
        OR: [
          { departmentId: null },
          ...(departmentId ? [{ departmentId }] : []),
        ],
      },
    });
    if (closed)
      throw new BadRequestException(
        'Табель месяца закрыт. Сначала откройте корректировку с причиной',
      );
  }

  getHolidays(year: number) {
    return getKazakhstanHolidays(year);
  }

  async getDataStatus(user?: RequestUser) {
    const ids = await this.scopedDepartmentIds(user);
    const result = await this.prisma.timesheetRecord.aggregate({
      where: {
        source: 'hikcentral',
        ...(ids === null ? {} : { person: { departmentId: { in: [...ids] } } }),
      },
      _max: { date: true, updatedAt: true },
      _count: true,
    });
    return {
      latestDate: result._max.date,
      updatedAt: result._max.updatedAt,
      count: result._count,
    };
  }

  async getStoredAccessEvents(user: RequestUser) {
    const departments = await this.scopedDepartmentIds(user);
    const training = process.env.AZIA_TRAINING_STAND === 'true';
    const result = {
      checkedAt: new Date().toISOString(),
      source: training ? 'Учебные проходы' : 'Сохранённые проходы',
      stored: true,
      doorStateSupported: false,
    };
    if (departments?.length === 0) return { ...result, events: [] };
    const people = await this.prisma.person.findMany({
      select: {
        id: true,
        name: true,
        departmentId: true,
        iin: true,
        cardNumber: true,
      },
    });
    const identity = new Map<string, (typeof people)[number] | null>();
    for (const person of people) {
      for (const key of new Set([person.id, person.iin, person.cardNumber])) {
        if (key) identity.set(key, identity.has(key) ? null : person);
      }
    }
    const allowed = new Set(departments);
    const readable = (person: (typeof people)[number]) =>
      departments === null ||
      (!!person.departmentId && allowed.has(person.departmentId));
    const keys = [...identity].flatMap(([key, person]) =>
      person && readable(person) ? [key] : [],
    );
    const rows = await this.prisma.skudEvent.findMany({
      where: {
        eventTime: { not: null },
        OR: [{ employeeId: { in: keys } }, { cardNo: { in: keys } }],
      },
      orderBy: [{ eventTime: 'desc' }, { id: 'desc' }],
      take: 200,
      select: {
        id: true,
        eventTime: true,
        employeeId: true,
        cardNo: true,
        deviceName: true,
        readerName: true,
        direction: true,
      },
    });
    return {
      ...result,
      events: rows.flatMap((row) => {
        const employee = row.employeeId
          ? identity.get(row.employeeId)
          : undefined;
        const card = row.cardNo ? identity.get(row.cardNo) : undefined;
        if (
          employee === null ||
          card === null ||
          (employee && card && employee.id !== card.id)
        )
          return [];
        const person = employee ?? card;
        if (!person || !readable(person) || !row.eventTime) return [];
        return [
          {
            id: row.id,
            time: row.eventTime.toISOString(),
            personName: person.name,
            device: row.readerName || row.deviceName || '',
            type: 'passage' as const,
            detail:
              row.direction === 'entry'
                ? 'Вход'
                : row.direction === 'exit'
                  ? 'Выход'
                  : 'Направление не передано',
          },
        ];
      }),
    };
  }

  async getSummary(filters: ReportFilters, user?: RequestUser) {
    const scopeIds = await this.scopedDepartmentIds(user);
    const load = () => this.buildSummary(filters, scopeIds);
    return this.reportCache
      ? this.reportCache.remember(reportKey('summary', filters, scopeIds), load)
      : load();
  }

  private async buildSummary(
    filters: ReportFilters,
    scopeIds: readonly string[] | null,
  ) {
    const { year, month } = filters;
    const daysInMonth = new Date(year, month, 0).getDate();
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month - 1, daysInMonth, 23, 59, 59, 999);

    const dayNames = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ] as const;

    const settings = await this.prisma.timesheetSettings.findFirst({
      where: {
        year,
        month,
        departmentId: filters.departmentId || null,
      },
    });

    const defaultSchedule = {
      monday: { isWorking: true, hours: 7 },
      tuesday: { isWorking: true, hours: 7 },
      wednesday: { isWorking: true, hours: 7 },
      thursday: { isWorking: true, hours: 7 },
      friday: { isWorking: true, hours: 7 },
      saturday: { isWorking: false, hours: 0 },
      sunday: { isWorking: false, hours: 0 },
    };

    type ScheduleDay = { isWorking?: boolean; hours?: number };
    const schedule =
      (settings?.schedule as Record<string, ScheduleDay>) || defaultSchedule;
    const holidaySet = new Set(
      ((settings?.holidays as { date: string; name?: string }[]) || []).map(
        (h) => h.date,
      ),
    );

    const personWhere: Prisma.PersonWhereInput = {
      status: { not: 'fired' },
      OR: [
        {
          department: { name: { notIn: EXCLUDED_FROM_TIMESHEET_DEPARTMENTS } },
        },
        { departmentId: null },
      ],
    };
    if (filters.departmentId) {
      personWhere.departmentId = filters.departmentId;
    }
    const requestedScopeIds = scopeIds ?? filters.departmentIds;
    if (requestedScopeIds !== undefined)
      personWhere.AND = [{ departmentId: { in: [...requestedScopeIds] } }];

    const people = await this.prisma.person.findMany({
      where: personWhere,
      omit: { photo: true },
      include: {
        department: {
          include: {
            organization: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const personIds = people.map((person) => person.id);
    const monthEntries = {
      date: { gte: start, lte: end },
      personId: { in: personIds },
    };
    const [records, plans, absences] = await Promise.all([
      this.prisma.timesheetRecord.findMany({ where: monthEntries }),
      this.prisma.employeeSchedule.findMany({ where: monthEntries }),
      confirmedAbsences(
        this.prisma,
        personIds,
        new Date(Date.UTC(year, month - 1, 1)),
        new Date(Date.UTC(year, month, 1)),
      ),
    ]);
    const planMap = new Map(
      plans.map((p) => [
        p.personId + '#' + p.date.toISOString().slice(0, 10),
        p,
      ]),
    );

    // Prepare day metadata for the whole month
    const dayInfo = new Map<
      number,
      {
        dateStr: string;
        isWeekend: boolean;
        isWorking: boolean;
        isHoliday: boolean;
        hours: number;
        actualHours: number;
      }
    >();
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(year, month - 1, d);
      const dayKey = dayNames[date.getDay()];
      const daySchedule = schedule[dayKey];
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isWeekend = dayKey === 'saturday' || dayKey === 'sunday';
      const isHoliday = holidaySet.has(dateStr);
      const isWorking = !isWeekend && !isHoliday && !!daySchedule?.isWorking;
      dayInfo.set(d, {
        dateStr,
        isWeekend,
        isWorking,
        isHoliday,
        hours: isWorking ? 7 : 0,
        actualHours: 0,
      });
    }

    // Map records by person and date
    const recordsByPersonDate = new Map<string, Map<string, TimesheetRecord>>();
    for (const r of canonicalRecords(records)) {
      const dateStr = r.date.toISOString().slice(0, 10);
      if (!recordsByPersonDate.has(r.personId)) {
        recordsByPersonDate.set(r.personId, new Map());
      }
      recordsByPersonDate.get(r.personId)!.set(dateStr, r);
    }

    const personStats = new Map<string, { hours: number; days: number }>();
    const personDays = new Map<string, Record<string, TimesheetDayInfo>>();

    for (const p of people) {
      let totalHours = 0;
      let totalDays = 0;
      const days: Record<string, TimesheetDayInfo> = {};
      const personRecords: Map<string, TimesheetRecord> =
        recordsByPersonDate.get(p.id) || new Map<string, TimesheetRecord>();

      for (let d = 1; d <= daysInMonth; d++) {
        const info = dayInfo.get(d)!;
        const record = personRecords.get(info.dateStr);
        const actualHours = record?.hours ?? 0;
        const plan = planMap.get(p.id + '#' + info.dateStr);
        const absence = absences.get(p.id + '#' + info.dateStr);
        const hours = Math.max(
          0,
          Math.min(plan?.isWorking ? plan.creditHours : 7, actualHours),
        );
        days[info.dateStr] = {
          hours,
          actualHours,
          type: record?.type || undefined,
          ...(absence === vacationAbsence || absence === unpaidVacationAbsence
            ? { absence }
            : {}),
          isWorking: plan?.isWorking ?? info.isWorking,
          isHoliday: info.isHoliday,
          isWeekend: info.isWeekend,
        };
        totalHours += hours;
        if (hours > 0) {
          totalDays += 1;
        }
      }

      personStats.set(p.id, { hours: totalHours, days: totalDays });
      personDays.set(p.id, days);
    }

    const personNorm = new Map<string, number>();
    for (const p of people) {
      let norm = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const info = dayInfo.get(d)!;
        const plan = planMap.get(p.id + '#' + info.dateStr);
        if (plan?.isWorking ?? info.isWorking) {
          norm += plan?.creditHours ?? info.hours;
        }
      }
      personNorm.set(p.id, norm);
    }

    const root = new Map<string, TimesheetSummaryNode>();

    for (const p of people) {
      if (
        filters.organizationId &&
        p.department?.organizationId !== filters.organizationId
      ) {
        continue;
      }

      const orgId = p.department?.organizationId || 'unknown';
      const orgName = p.department?.organization?.name || 'Без организации';
      const deptId = p.departmentId || 'no-dept';
      const deptName = p.department?.name || 'Без отдела';

      if (!root.has(orgId)) {
        root.set(orgId, {
          id: orgId,
          name: orgName,
          type: 'organization',
          totalDays: 0,
          totalHours: 0,
          normHours: 0,
          days: {},
          children: [],
        });
      }
      const org = root.get(orgId)!;

      let department = org.children.find((c) => c.id === deptId);
      if (!department) {
        department = {
          id: deptId,
          name: deptName,
          type: 'department',
          totalDays: 0,
          totalHours: 0,
          normHours: 0,
          days: {},
          children: [],
        };
        org.children.push(department);
      }

      const stats = personStats.get(p.id) || { hours: 0, days: 0 };
      department.children.push({
        id: p.id,
        name: p.name,
        type: 'person',
        totalDays: stats.days,
        totalHours: stats.hours,
        normHours: personNorm.get(p.id) || 0,
        days: personDays.get(p.id) || {},
        children: [],
      });
    }

    const rollup = (node: TimesheetSummaryNode) => {
      for (const child of node.children) {
        rollup(child);
        node.totalDays += child.totalDays;
        node.totalHours += child.totalHours;
        node.normHours += child.normHours;
        for (const [dateStr, info] of Object.entries(child.days)) {
          if (!node.days[dateStr]) {
            node.days[dateStr] = {
              hours: 0,
              actualHours: 0,
              isWorking: info.isWorking,
              isHoliday: info.isHoliday,
              isWeekend: info.isWeekend,
            };
          }
          node.days[dateStr].hours += info.hours;
          node.days[dateStr].actualHours += info.actualHours;
        }
      }
    };

    const organizations = Array.from(root.values());
    for (const org of organizations) {
      rollup(org);
    }

    return {
      year,
      month,
      organizations,
    };
  }

  async findAllSettings(
    filters: {
      year?: string;
      month?: string;
      departmentId?: string;
    },
    user?: RequestUser,
  ): Promise<TimesheetSettings[]> {
    const ids = await this.scopedDepartmentIds(user);
    const where: Prisma.TimesheetSettingsWhereInput = {};
    if (ids !== null)
      where.AND = [
        { OR: [{ departmentId: null }, { departmentId: { in: [...ids] } }] },
      ];
    if (filters.year) {
      where.year = Number(filters.year);
    }
    if (filters.month) {
      where.month = Number(filters.month);
    }
    if (filters.departmentId) {
      where.departmentId = filters.departmentId;
    }
    return this.prisma.timesheetSettings.findMany({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
  }

  async findOneSettings(id: string): Promise<TimesheetSettings> {
    const settings = await this.prisma.timesheetSettings.findUnique({
      where: { id },
    });
    if (!settings) {
      throw new NotFoundException(`Timesheet settings with id ${id} not found`);
    }
    return settings;
  }

  createSettings(dto: CreateTimesheetSettingsDto): Promise<TimesheetSettings> {
    return this.prisma.timesheetSettings.create({
      data: {
        ...dto,
        schedule: normalizeSchedule(
          dto.schedule ?? {},
        ) as Prisma.InputJsonValue,
        transfers: (dto.transfers ?? []) as Prisma.InputJsonValue,
        holidays: (dto.holidays ?? []) as Prisma.InputJsonValue,
      },
    });
  }

  async updateSettings(
    id: string,
    dto: UpdateTimesheetSettingsDto,
  ): Promise<TimesheetSettings> {
    await this.findOneSettings(id);
    const data: Prisma.TimesheetSettingsUpdateInput = {
      year: dto.year,
      month: dto.month,
      departmentId: dto.departmentId,
      workDays: dto.workDays,
      weekStart: dto.weekStart,
    };
    if (dto.schedule !== undefined) {
      data.schedule = normalizeSchedule(dto.schedule) as Prisma.InputJsonValue;
    }
    if (dto.transfers !== undefined) {
      data.transfers = dto.transfers as Prisma.InputJsonValue;
    }
    if (dto.holidays !== undefined) {
      data.holidays = dto.holidays as Prisma.InputJsonValue;
    }
    return this.prisma.timesheetSettings.update({
      where: { id },
      data,
    });
  }

  async removeSettings(id: string): Promise<TimesheetSettings> {
    await this.findOneSettings(id);
    return this.prisma.timesheetSettings.delete({ where: { id } });
  }

  async findRecords(
    filters: {
      personId?: string;
      start?: string;
      end?: string;
      compact?: boolean;
    },
    user?: RequestUser,
  ): Promise<TimesheetRecord[]> {
    const scopeIds = await this.scopedDepartmentIds(user);
    const where: Prisma.TimesheetRecordWhereInput = {
      OR: [
        {
          person: {
            department: {
              name: { notIn: EXCLUDED_FROM_TIMESHEET_DEPARTMENTS },
            },
          },
        },
        { person: { departmentId: null } },
      ],
    };
    if (filters.personId) {
      where.personId = filters.personId;
    }
    if (scopeIds !== null)
      where.AND = [{ person: { departmentId: { in: [...scopeIds] } } }];
    if (filters.start || filters.end) {
      where.date = {};
      if (filters.start) {
        (where.date as Prisma.DateTimeFilter).gte = new Date(filters.start);
      }
      if (filters.end) {
        (where.date as Prisma.DateTimeFilter).lte = new Date(filters.end);
      }
    }
    const records = canonicalRecords(
      await this.prisma.timesheetRecord.findMany({
        where,
        orderBy: { date: 'asc' },
      }),
    );
    return filters.compact ? records.map(compactRecord) : records;
  }

  async createBulkRecords(
    dto: {
      records: CreateTimesheetRecordDto[];
    },
    user?: RequestUser,
  ): Promise<{ count: number }> {
    if (dto.records.some((record) => isVacationRecordType(record.type)))
      throw new BadRequestException(
        'Отпуск попадает в табель по приказу с ЭЦП.',
      );
    const people = await this.prisma.person.findMany({
      where: { id: { in: dto.records.map((record) => record.personId) } },
      select: { id: true, departmentId: true },
    });
    const departments = new Map(
      people.map((person) => [person.id, person.departmentId]),
    );
    if (dto.records.some((record) => !departments.has(record.personId)))
      throw new BadRequestException('Сотрудник не найден');
    if (
      dto.records.some(
        (record) =>
          record.departmentId &&
          record.departmentId !== departments.get(record.personId),
      )
    )
      throw new BadRequestException(
        'Подразделение записи должно совпадать с подразделением сотрудника',
      );
    if (
      dto.records.some(
        (record) =>
          !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
          !Number.isFinite(Date.parse(record.date)) ||
          new Date(record.date).toISOString().slice(0, 10) !== record.date,
      )
    )
      throw new BadRequestException(
        'Укажите существующую календарную дату YYYY-MM-DD',
      );
    const scopeIds = await this.scopedDepartmentIds(user);
    if (
      scopeIds !== null &&
      dto.records.some(
        (record) => !scopeIds.includes(departments.get(record.personId) || ''),
      )
    )
      throw new ForbiddenException('Нет доступа к подразделению сотрудника.');
    const closed = await this.prisma.timesheetClosure.findMany({
      where: { status: 'closed' },
    });
    if (
      dto.records.some((record) => {
        const date = new Date(record.date);
        return closed.some(
          (period) =>
            period.year === date.getUTCFullYear() &&
            period.month === date.getUTCMonth() + 1 &&
            (!period.departmentId ||
              period.departmentId === departments.get(record.personId)),
        );
      })
    )
      throw new BadRequestException(
        'Табель месяца закрыт. Сначала откройте корректировку с причиной',
      );
    const data = dto.records.map((record) => ({
      ...record,
      departmentId: departments.get(record.personId),
      source: 'manual',
      hours:
        record.hours === undefined
          ? undefined
          : Math.max(0, Math.min(7, record.hours)),
      date: new Date(record.date),
    })) as Prisma.TimesheetRecordCreateManyInput[];
    const plans = await this.prisma.employeeSchedule.findMany({
      where: {
        OR: dto.records.map((record) => ({
          personId: record.personId,
          date: new Date(record.date),
        })),
      },
    });
    for (const record of dto.records) {
      const plan = plans.find(
        (p) =>
          p.personId === record.personId &&
          p.date.toISOString().slice(0, 10) === record.date.slice(0, 10),
      );
      if (
        record.hours !== undefined &&
        record.hours > (plan?.isWorking ? plan.creditHours : 7)
      )
        throw new BadRequestException('Часы превышают норму выбранного дня');
    }
    return this.prisma.$transaction(async (tx) => {
      const unique = new Map(
        data.map((record) => [
          `${record.personId}:${new Date(record.date).toISOString().slice(0, 10)}`,
          record,
        ]),
      );
      // The same order also prevents deadlocks when batches overlap.
      for (const key of [...unique.keys()].sort()) {
        const record = unique.get(key)!;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + key}))`;
        const date = new Date(record.date);
        const end = new Date(date.getTime() + 86400000);
        const existing = canonicalRecords(
          await tx.timesheetRecord.findMany({
            where: { personId: record.personId, date: { gte: date, lt: end } },
          }),
        )[0];
        if (existing)
          await tx.timesheetRecord.update({
            where: { id: existing.id },
            data: record,
          });
        else await tx.timesheetRecord.create({ data: record });
      }
      return { count: unique.size };
    });
  }

  async findOneRecord(id: string): Promise<TimesheetRecord> {
    const record = await this.prisma.timesheetRecord.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(`Timesheet record with id ${id} not found`);
    }
    return record;
  }

  async updateRecord(
    id: string,
    dto: UpdateTimesheetRecordDto,
    user?: RequestUser,
  ): Promise<TimesheetRecord> {
    const original = await this.findOneRecord(id);
    if (
      isVacationRecordType(dto.type) ||
      (dto.date &&
        dto.type === undefined &&
        isVacationRecordType(original.type))
    )
      throw new BadRequestException(
        'Отпуск попадает в табель по приказу с ЭЦП.',
      );
    if (dto.personId && dto.personId !== original.personId)
      throw new BadRequestException(
        'Нельзя переносить запись табеля другому сотруднику',
      );
    const scopeIds = await this.scopedDepartmentIds(user);
    if (
      scopeIds !== null &&
      (!original.departmentId || !scopeIds.includes(original.departmentId))
    )
      throw new ForbiddenException('Нет доступа к записи табеля.');
    await this.assertMonthOpen(original.date, original.departmentId);
    if (dto.date)
      await this.assertMonthOpen(new Date(dto.date), original.departmentId);
    const plan = await this.prisma.employeeSchedule.findUnique({
      where: {
        personId_date: {
          personId: original.personId,
          date: dto.date ? new Date(dto.date) : original.date,
        },
      },
    });
    if (
      dto.hours !== undefined &&
      dto.hours > (plan?.isWorking ? plan.creditHours : 7)
    )
      throw new BadRequestException('Часы превышают норму выбранного дня');
    const data: Prisma.TimesheetRecordUpdateInput = {
      ...dto,
      source: 'manual',
    };
    if (dto.date) {
      data.date = new Date(dto.date);
    }
    return this.prisma.timesheetRecord.update({ where: { id }, data });
  }

  async removeRecord(id: string, user?: RequestUser): Promise<TimesheetRecord> {
    const record = await this.findOneRecord(id);
    const scopeIds = await this.scopedDepartmentIds(user);
    if (
      scopeIds !== null &&
      (!record.departmentId || !scopeIds.includes(record.departmentId))
    )
      throw new ForbiddenException('Нет доступа к записи табеля.');
    await this.assertMonthOpen(record.date, record.departmentId);
    return this.prisma.timesheetRecord.delete({ where: { id } });
  }

  async getAttendanceReport(filters: ReportFilters, user?: RequestUser) {
    const scopeIds = await this.scopedDepartmentIds(user);
    const load = () => this.buildAttendanceReport(filters, scopeIds);
    return this.reportCache
      ? this.reportCache.remember(
          reportKey('attendance', filters, scopeIds),
          load,
        )
      : load();
  }

  private async buildAttendanceReport(
    filters: ReportFilters,
    scopeIds: readonly string[] | null,
  ) {
    const { year, month } = filters;
    const start = new Date(Date.UTC(year, month - 1, 1));
    const end = new Date(Date.UTC(year, month, 1));
    const requestedScopeIds = scopeIds ?? filters.departmentIds;
    const people = await this.prisma.person.findMany({
      where: {
        status: { not: 'fired' },
        ...(filters.personId ? { id: filters.personId } : {}),
        ...(requestedScopeIds !== undefined && filters.departmentId
          ? { AND: [{ departmentId: filters.departmentId }] }
          : {}),
        ...(requestedScopeIds !== undefined
          ? { departmentId: { in: [...requestedScopeIds] } }
          : filters.departmentId
            ? { departmentId: filters.departmentId }
            : {}),
        OR: [
          {
            department: {
              name: { notIn: EXCLUDED_FROM_TIMESHEET_DEPARTMENTS },
              ...(filters.organizationId
                ? { organizationId: filters.organizationId }
                : {}),
            },
          },
          ...(!filters.organizationId ? [{ departmentId: null }] : []),
        ],
      },
      omit: { photo: true },
      include: { department: { include: { organization: true } } },
      orderBy: { name: 'asc' },
    });
    const [records, rawEvents, integration, settings] = await Promise.all([
      this.prisma.timesheetRecord.findMany({
        where: {
          personId: { in: people.map((p) => p.id) },
          date: { gte: start, lt: end },
        },
      }),
      this.prisma.skudEvent.findMany({
        where: { eventDate: { gte: start, lt: end } },
        select: {
          employeeId: true,
          cardNo: true,
          personName: true,
          eventDate: true,
          eventTimeOnly: true,
          direction: true,
          readerName: true,
          deviceName: true,
        },
        orderBy: { eventTime: 'asc' },
      }),
      this.prisma.integrationSettings.findFirst({
        where: { type: 'HIKCENTRAL' },
      }),
      this.prisma.timesheetSettings.findMany({ where: { year, month } }),
    ]);
    const plans = await this.prisma.employeeSchedule.findMany({
      where: {
        personId: { in: people.map((p) => p.id) },
        date: { gte: start, lt: end },
      },
    });
    const planMap = new Map(
      plans.map((p) => [
        p.personId + '#' + p.date.toISOString().slice(0, 10),
        p,
      ]),
    );
    const directionMode =
      (integration?.config as Record<string, unknown> | null)
        ?.attendanceDirectionMode === 'alternating'
        ? ('alternating' as const)
        : ('explicit' as const);
    const peopleByKey = new Map<string, (typeof people)[number]>();
    const absences = await confirmedAbsences(
      this.prisma,
      people.map((p) => p.id),
      start,
      end,
    );
    for (const person of people)
      for (const key of [
        person.id,
        person.iin,
        person.cardNumber,
        person.name.toLowerCase().trim(),
      ])
        if (key) peopleByKey.set(key, person);
    const recordMap = new Map(
      canonicalRecords(records).map((record) => [
        record.personId + '#' + record.date.toISOString().slice(0, 10),
        record,
      ]),
    );
    const eventMap = new Map<string, AttendanceEvent[]>();
    for (const event of rawEvents) {
      const person =
        peopleByKey.get(event.employeeId || '') ||
        peopleByKey.get(event.cardNo || '') ||
        peopleByKey.get(event.personName?.toLowerCase().trim() || '');
      if (!person || !event.eventDate || !event.eventTimeOnly) continue;
      const key = person.id + '#' + event.eventDate.toISOString().slice(0, 10);
      const list = eventMap.get(key) || [];
      list.push({
        time: event.eventTimeOnly,
        direction:
          event.direction === 'entry' || event.direction === 'exit'
            ? event.direction
            : 'unknown',
        device: event.readerName || event.deviceName || undefined,
      });
      eventMap.set(key, list);
    }
    const now = new Date(),
      localNow = localAttendanceTime(now.toISOString())!,
      today = localNow.date;
    const weekdayNames = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const defaultHolidays = getKazakhstanHolidays(year);
    const isWorking = (person: (typeof people)[number], date: string) => {
      if (absences.has(person.id + '#' + date)) return false;
      const plan = planMap.get(person.id + '#' + date);
      if (plan) return plan.isWorking;
      const setting =
        settings.find(
          (setting) => setting.departmentId === person.departmentId,
        ) || settings.find((setting) => !setting.departmentId);
      const holidays =
        (setting?.holidays as { date: string }[] | null) || defaultHolidays;
      if (holidays.some((h) => h.date === date)) return false;
      const weekDay = new Date(date + 'T12:00:00Z').getUTCDay();
      const schedule = setting?.schedule as Record<
        string,
        { isWorking?: boolean }
      > | null;
      return (
        schedule?.[weekdayNames[weekDay]]?.isWorking ??
        (weekDay !== 0 && weekDay !== 6)
      );
    };
    const keys = new Set([...recordMap.keys(), ...eventMap.keys()]);
    for (const key of absences.keys())
      if (key.split('#')[1] <= today) keys.add(key);
    for (const plan of plans)
      if (plan.isWorking && plan.date.toISOString().slice(0, 10) <= today)
        keys.add(plan.personId + '#' + plan.date.toISOString().slice(0, 10));
    if (filters.personId && people[0])
      for (
        let day = 1;
        day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
        day++
      ) {
        const date =
          year +
          '-' +
          String(month).padStart(2, '0') +
          '-' +
          String(day).padStart(2, '0');
        if (date <= today && isWorking(people[0], date))
          keys.add(people[0].id + '#' + date);
      }
    const days = [...keys]
      .flatMap((key) => {
        const [personId, date] = key.split('#');
        const person = peopleByKey.get(personId);
        if (!person || date > today) return [];
        const record = recordMap.get(key);
        let detail: {
          attendance?: { version?: number; events?: AttendanceEvent[] };
        } = {};
        try {
          detail = record?.comment
            ? (JSON.parse(record.comment) as typeof detail)
            : {};
        } catch {
          /* Legacy free-text comments. */
        }
        const saved = detail?.attendance?.events;
        const events = Array.isArray(saved)
          ? saved.filter(
              (event) =>
                event &&
                typeof event.time === 'string' &&
                ['entry', 'exit', 'unknown'].includes(event.direction),
            )
          : eventMap.get(key) || [];
        const working = isWorking(person, date);
        const analysis = analyzeAttendance(events, {
          date,
          now,
          localNow,
          isWorking: working,
          directionMode,
          plan: planMap.get(key),
        });
        const absence = absences.get(key);
        if (absence && !events.length) {
          analysis.status = 'complete';
          analysis.flags = [
            { code: 'excused', label: absence, severity: 'info' },
          ];
        }
        if (absence && events.length) {
          analysis.status = 'review';
          analysis.flags.push({
            code: 'presence_during_absence',
            label: 'Проходы в период: ' + absence,
            severity: 'critical',
          });
        }
        if (!events.length && record && !absence) {
          analysis.firstPass = record.arrival || null;
          analysis.lastPass = record.departure || null;
          analysis.status = 'review';
          analysis.flags = [
            {
              code: 'summary_only',
              label: 'Нет полного журнала проходов — загрузите период из СКУД',
              severity: 'warning',
            },
          ];
          if (
            [
              'vacation',
              'sick',
              'trip',
              'отпуск',
              'больничный',
              'командировка',
            ].includes(record.type || '')
          ) {
            analysis.status = 'complete';
            analysis.flags = [
              { code: 'excused', label: record.type!, severity: 'info' },
            ];
          }
        }
        return [
          {
            personId,
            personName: person.name,
            departmentId: person.departmentId || null,
            organizationId: person.department?.organizationId || null,
            departmentName: person.department?.name || 'Без отдела',
            organizationName:
              person.department?.organization?.name || 'Без организации',
            date,
            directionMode,
            absence,
            isWorking: working,
            plan: planMap.get(key)
              ? {
                  workStart: planMap.get(key)!.workStart,
                  workEnd: planMap.get(key)!.workEnd,
                  lunchStart: planMap.get(key)!.lunchStart,
                  lunchEnd: planMap.get(key)!.lunchEnd,
                  creditHours: planMap.get(key)!.creditHours,
                  isWorking: planMap.get(key)!.isWorking,
                  updatedAt: planMap.get(key)!.updatedAt,
                }
              : undefined,
            ...analysis,
          },
        ];
      })
      .sort(
        (a, b) =>
          a.personName.localeCompare(b.personName, 'ru') ||
          a.date.localeCompare(b.date),
      );
    const reviews = await this.prisma.timesheetReview.findMany({
      where: { date: { gte: start, lt: end } },
    });
    const reviewMap = new Map(
      reviews.map((review) => [
        review.personId + '#' + review.date.toISOString().slice(0, 10),
        review,
      ]),
    );
    return {
      year,
      month,
      policy: ATTENDANCE_POLICY,
      directionMode,
      days: days.map((day) => {
        const review = reviewMap.get(day.personId + '#' + day.date);
        return {
          ...day,
          reviewed:
            !!review &&
            review.hash ===
              attendanceFingerprint(
                day,
                recordMap.get(day.personId + '#' + day.date),
              ),
        };
      }),
    };
  }

  async getBreaksReport(
    filters: {
      year: number;
      month: number;
      organizationId?: string;
      departmentId?: string;
      departmentIds?: readonly string[];
      personId?: string;
    },
    user?: RequestUser,
  ): Promise<BreaksReport> {
    const report = await this.getAttendanceReport(filters, user);
    const days = report.days
      .filter((day) => day.breakMin !== null && day.intervals.length)
      .map((day) => ({
        personId: day.personId,
        personName: day.personName,
        departmentName: day.departmentName,
        date: day.date,
        intervals: day.intervals.map((interval) => ({
          exitTime: interval.exitTime,
          entryTime: interval.entryTime,
          durationMin: interval.durationMin,
          lunchOverlapMin: interval.lunchMin,
          countedMin: interval.breakMin,
        })),
        totalMin: day.intervals.reduce(
          (sum, interval) => sum + interval.durationMin,
          0,
        ),
        countedMin: day.breakMin!,
        breakCount: day.intervals.filter((interval) => interval.breakMin > 0)
          .length,
      }));
    return {
      year: report.year,
      month: report.month,
      days,
      monthTotalMin: days.reduce((sum, day) => sum + day.totalMin, 0),
      monthCountedMin: days.reduce((sum, day) => sum + day.countedMin, 0),
    };
  }
}
