import type {
  LiveSkudEvent,
  HikCentralConfig,
  HikCentralPerson,
  HikCentralEvent,
  TimesheetRecord,
  BumblebeeAttendanceRecord,
  BumblebeeTransactionRecord,
} from './hikcentral.types';
export type {
  LiveSkudEvent,
  HikCentralConfig,
  HikCentralPerson,
  HikCentralEvent,
  TimesheetRecord,
  BumblebeeAttendanceRecord,
  BumblebeeTransactionRecord,
} from './hikcentral.types';
import {
  creditedHours,
  attendanceCredit,
} from '../timesheet/timesheet-credit.util';
import {
  analyzeAttendance,
  localAttendanceTime,
  type AttendanceEvent,
} from '../timesheet/attendance.util';
import { HikcentralHttpClient } from './hikcentral-http.client';
import { createHash } from 'node:crypto';
import {
  Injectable,
  BadRequestException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import * as fs from 'fs';
import * as path from 'path';
import { IntegrationsService } from '../integrations/integrations.service';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import type { Browser, Page } from 'playwright';

const EXCLUDED_SKUD_DEPARTMENTS = ['Арендаторы'];

@Injectable()
export class HikcentralService implements OnModuleInit, OnModuleDestroy {
  private config: HikCentralConfig;
  private envConfig: HikCentralConfig;
  private readonly logger = new Logger(HikcentralService.name);
  private isSyncing = false;
  private attendanceSyncInProgress = false;
  private liveSession?: {
    page: Page;
    browser: Browser;
    sid: string;
    expiresAt: number;
  };
  private liveRequest?: Promise<{
    events: LiveSkudEvent[];
    checkedAt: string;
    source: string;
    doorStateSupported: boolean;
  }>;
  private liveCache?: {
    events: LiveSkudEvent[];
    checkedAt: string;
    source: string;
    doorStateSupported: boolean;
  };
  private liveIdleTimer?: ReturnType<typeof setTimeout>;

  async onModuleDestroy() {
    clearTimeout(this.liveIdleTimer);
    await this.liveSession?.browser.close();
  }

  async liveEvents() {
    await this.loadConfig();
    if (!this.config.enabled || this.config.mockMode)
      throw new BadRequestException(
        'Живые события доступны только при подключении реальной СКУД',
      );
    if (
      this.liveCache &&
      Date.now() - Date.parse(this.liveCache.checkedAt) < 10000
    )
      return this.liveCache;
    if (this.liveRequest) return this.liveRequest;
    this.liveRequest = this.readLiveEvents();
    try {
      this.liveCache = await this.liveRequest;
      return this.liveCache;
    } finally {
      this.liveRequest = undefined;
    }
  }

  private async readLiveEvents() {
    const today = this.formatDateLocal(new Date());
    if (this.config.syncMode !== 'bumblebee') {
      const response =
        this.config.syncMode === 'pgsql'
          ? await this.fetchEventsFromDb(today, today)
          : await this.fetchEvents(today, today);
      return {
        events: response.events
          .slice(-200)
          .reverse()
          .map((event) => ({
            id: createHash('sha256')
              .update(JSON.stringify(event))
              .digest('hex'),
            time: event.eventTime || `${event.date}T${event.time}:00+05:00`,
            personName: event.personName,
            device: event.deviceName || '',
            type: 'passage' as const,
            detail: event.direction || 'Направление не передано',
          })),
        checkedAt: new Date().toISOString(),
        source:
          this.config.syncMode === 'pgsql'
            ? 'Локальный журнал СКУД'
            : 'HikCentral API',
        doorStateSupported: false,
      };
    }
    try {
      if (
        !this.liveSession ||
        this.liveSession.expiresAt < Date.now() ||
        this.liveSession.page.isClosed()
      ) {
        await this.liveSession?.browser.close();
        this.liveSession = {
          ...(await this.loginToBumblebee()),
          expiresAt: Date.now() + 20 * 60000,
        };
      }
      clearTimeout(this.liveIdleTimer);
      this.liveIdleTimer = setTimeout(() => {
        const session = this.liveSession;
        this.liveSession = undefined;
        void session?.browser.close();
      }, 120000);
      const records = await this.fetchBumblebeeTransactions(
        this.liveSession.page,
        this.liveSession.sid,
        today,
        today,
      );
      const events = records
        .flatMap((record) => {
          if (!record.SwipeTime) return [];
          return [
            {
              id: createHash('sha256')
                .update(
                  JSON.stringify([
                    record.PersonInfo?.EmployeeID,
                    record.SwipeTime,
                    record.AttendancePointName,
                    record.SwipeType,
                  ]),
                )
                .digest('hex'),
              time: record.SwipeTime,
              personName:
                record.PersonInfo?.FullName || 'Неизвестный сотрудник',
              device: record.AttendancePointName || '',
              type: 'passage' as const,
              detail:
                'Регистрация прохода; направление не передано контроллером',
            },
          ];
        })
        .sort((a, b) => b.time.localeCompare(a.time))
        .slice(0, 200);
      return {
        events: [...new Map(events.map((event) => [event.id, event])).values()],
        checkedAt: new Date().toISOString(),
        source: 'HikCentral — журнал транзакций',
        doorStateSupported: false,
      };
    } catch (error) {
      await this.liveSession?.browser.close();
      this.liveSession = undefined;
      throw error;
    }
  }

  async onModuleInit(): Promise<void> {
    await this.loadConfig();
  }

  constructor(
    private readonly configService: ConfigService,
    private readonly integrationsService: IntegrationsService,
    private readonly prisma: PrismaService,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly httpClient: HikcentralHttpClient,
  ) {
    const toBool = (value: unknown): boolean =>
      value === true || String(value).toLowerCase() === 'true';

    this.envConfig = {
      enabled: toBool(this.configService.get('HIKCENTRAL_ENABLED')),
      syncMode:
        (this.configService.get<string>(
          'HIKCENTRAL_SYNC_MODE',
        ) as HikCentralConfig['syncMode']) ?? 'openapi',
      baseUrl:
        this.configService.get<string>('HIKCENTRAL_BASE_URL') ??
        'https://192.168.15.240',
      apiPath:
        this.configService.get<string>('HIKCENTRAL_API_PATH') ??
        '/artemis/api/acs/v1',
      authType:
        (this.configService.get<string>(
          'HIKCENTRAL_AUTH_TYPE',
        ) as HikCentralConfig['authType']) ?? 'basic',
      username:
        this.configService.get<string>('HIKCENTRAL_USERNAME') ?? 'admin',
      password: this.configService.get<string>('HIKCENTRAL_PASSWORD') ?? '',
      apiKey: this.configService.get<string>('HIKCENTRAL_API_KEY') ?? '',
      apiKeyHeader:
        this.configService.get<string>('HIKCENTRAL_API_KEY_HEADER') ??
        'X-Subject-Token',
      mockMode: toBool(this.configService.get('HIKCENTRAL_MOCK_MODE')),
      rejectUnauthorized:
        this.configService.get<string>('HIKCENTRAL_REJECT_UNAUTHORIZED') !==
        'false',
      directionMapping: {
        entry: ['entry', 'in', 'enter', '1', 'вход'],
        exit: ['exit', 'out', 'leave', '2', 'выход'],
      },
      autoSyncIntervalMin:
        Number(this.configService.get('HIKCENTRAL_AUTO_SYNC_INTERVAL_MIN')) ||
        10,
      morningFixHour:
        Number(this.configService.get('HIKCENTRAL_MORNING_FIX_HOUR')) || 9,
      pgSync: {
        enabled:
          this.configService.get<string>('HIKCENTRAL_PGSYNC_ENABLED') ===
          'true',
        tableName:
          this.configService.get<string>('HIKCENTRAL_PGSYNC_TABLE') ??
          'skud_events',
        schema: 'public',
        useSameDb: true,
        mapping: {},
      },
    };
    this.config = { ...this.envConfig };
  }

  private async loadConfig(): Promise<void> {
    const stored = await this.integrationsService.findByType('HIKCENTRAL');
    const { enabled, mockMode, config } =
      this.integrationsService.getHikCentralConfig(stored);
    this.config = {
      ...this.envConfig,
      enabled,
      mockMode,
      syncMode: config.syncMode || this.envConfig.syncMode || 'openapi',
      baseUrl: config.baseUrl || this.envConfig.baseUrl,
      apiPath: config.apiPath || this.envConfig.apiPath,
      authType: config.authType || this.envConfig.authType,
      username: config.username ?? this.envConfig.username,
      password: config.password ?? this.envConfig.password,
      apiKey: config.apiKey ?? this.envConfig.apiKey,
      apiKeyHeader: config.apiKeyHeader || this.envConfig.apiKeyHeader,
      rejectUnauthorized:
        config.rejectUnauthorized ?? this.envConfig.rejectUnauthorized,
      directionMapping: {
        entry: config.directionEntry ?? this.envConfig.directionMapping.entry,
        exit: config.directionExit ?? this.envConfig.directionMapping.exit,
      },
      autoSyncIntervalMin:
        config.autoSyncIntervalMin ?? this.envConfig.autoSyncIntervalMin,
      morningFixHour: config.morningFixHour ?? this.envConfig.morningFixHour,
      pgSync: config.pgSync ?? this.envConfig.pgSync,
      csvWatcher: config.csvWatcher ?? this.envConfig.csvWatcher,
      attendanceDirectionMode: config.attendanceDirectionMode || 'explicit',
      authenticationFailure: config.authenticationFailure,
    };
    this.refreshSchedule();
  }

  async getConfig(): Promise<Omit<HikCentralConfig, 'password' | 'apiKey'>> {
    await this.loadConfig();
    return Object.fromEntries(
      Object.entries(this.config).filter(
        ([key]) => key !== 'password' && key !== 'apiKey',
      ),
    ) as Omit<HikCentralConfig, 'password' | 'apiKey'>;
  }

  private isEnabled(): boolean {
    return this.config.enabled || this.config.mockMode;
  }

  private assertEnabled(): void {
    if (!this.isEnabled()) {
      throw new BadRequestException('HikCentral integration is disabled');
    }
  }

  private generateMockEvents(startDate?: string, endDate?: string): unknown {
    const events: HikCentralEvent[] = [];
    const start = startDate ?? '2026-07-01';
    const end = endDate ?? '2026-07-31';
    const people = [
      { name: 'Асхат Нурланов', iin: '770707300007', card: '1007', hour: 8 },
      { name: 'Динара Смагулова', iin: '880808300008', card: '1008', hour: 9 },
      { name: 'Марат Есенбаев', iin: '990909300009', card: '1009', hour: 7 },
    ];
    const s = new Date(`${start}T00:00:00`);
    const e = new Date(`${end}T00:00:00`);
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      people.forEach((p) => {
        const baseHour = p.hour;
        events.push({
          personName: p.name,
          personId: p.iin,
          cardNo: p.card,
          date: dateStr,
          time: `${String(baseHour).padStart(2, '0')}:00:00`,
          eventTime: `${dateStr}T${String(baseHour).padStart(2, '0')}:00:00`,
          direction: 'entry',
          deviceName: 'Турникет №1',
        });
        events.push({
          personName: p.name,
          personId: p.iin,
          cardNo: p.card,
          date: dateStr,
          time: `${String(baseHour + 9).padStart(2, '0')}:00:00`,
          eventTime: `${dateStr}T${String(baseHour + 9).padStart(2, '0')}:00:00`,
          direction: 'exit',
          deviceName: 'Турникет №1',
        });
      });
    }
    return { data: { list: events }, code: '0', msg: 'ok' };
  }

  private generateMockPeople(): unknown {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" fill="#e2e8f0"/><circle cx="60" cy="48" r="24" fill="#94a3b8"/><ellipse cx="60" cy="100" rx="36" ry="28" fill="#94a3b8"/></svg>`;
    const photoBase64 =
      'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    return {
      data: {
        list: [
          {
            personId: '770707300007',
            iin: '770707300007',
            cardNo: '1007',
            personName: 'Асхат Нурланов',
            department: 'Отдел продаж',
            photo: photoBase64,
          },
          {
            personId: '880808300008',
            iin: '880808300008',
            cardNo: '1008',
            personName: 'Динара Смагулова',
            department: 'Бухгалтерия',
            photo: photoBase64,
          },
          {
            personId: '990909300009',
            iin: '990909300009',
            cardNo: '1009',
            personName: 'Марат Есенбаев',
            department: 'Юридический отдел',
            photo: photoBase64,
          },
        ],
      },
      code: '0',
      msg: 'ok',
    };
  }

  private async requestHikCentral(
    endpoint: string,
    query: Record<string, string> = {},
  ): Promise<unknown> {
    this.assertEnabled();

    if (this.config.mockMode) {
      if (endpoint.includes('eventRecord') || endpoint.includes('events')) {
        return this.generateMockEvents(query.startDate, query.endDate);
      }
      if (endpoint.includes('person')) {
        return this.generateMockPeople();
      }
      return { data: [], code: '0', msg: 'ok' };
    }

    return this.httpClient.request(this.config, endpoint, query);
  }

  private extractString(
    data: Record<string, unknown>,
    keys: string[],
    fallback = '',
  ): string {
    for (const key of keys) {
      const value = data[key];
      if (typeof value === 'string') return value;
    }
    return fallback;
  }

  private normalizePerson(p: Record<string, unknown>): HikCentralPerson {
    return {
      personId: this.extractString(p, ['personId', 'employeeNo', 'certNo']),
      cardNo: this.extractString(p, ['cardNo', 'cardNumber']),
      personName: this.extractString(p, ['personName', 'employeeName', 'name']),
      department: this.extractString(p, ['department', 'deptName', 'orgName']),
      photo: this.extractString(p, ['photo', 'photoBase64', 'photoUrl']),
    };
  }

  private normalizeEvent(ev: Record<string, unknown>): HikCentralEvent | null {
    const dateTime = this.extractString(ev, [
      'eventTime',
      'time',
      'recordTime',
      'dateTime',
      'operateTime',
    ]);
    const dt = new Date(dateTime);
    if (isNaN(dt.getTime())) {
      return null;
    }
    const local = localAttendanceTime(dateTime)!;
    const dateStr = local.date;
    const timeStr = local.time;
    const direction = this.extractString(ev, [
      'inOut',
      'doorInOutState',
      'direction',
      'eventType',
    ]);
    return {
      personName: this.extractString(ev, [
        'personName',
        'employeeName',
        'name',
      ]),
      personId: this.extractString(ev, ['employeeNo', 'personId', 'certNo']),
      cardNo: this.extractString(ev, ['cardNo', 'cardNumber']),
      date: dateStr,
      time: timeStr,
      direction: direction.toLowerCase(),
      deviceName: this.extractString(ev, [
        'deviceName',
        'doorName',
        'pointName',
      ]),
    };
  }

  private isEntry(direction: string): boolean {
    return this.config.directionMapping.entry.some((x) =>
      direction.toLowerCase().includes(x),
    );
  }

  private isExit(direction: string): boolean {
    return this.config.directionMapping.exit.some((x) =>
      direction.toLowerCase().includes(x),
    );
  }

  async fetchEvents(
    startDate?: string,
    endDate?: string,
  ): Promise<{ events: HikCentralEvent[]; count: number }> {
    await this.loadConfig();
    this.assertEnabled();
    const query: Record<string, string> = {};
    if (startDate) query.startDate = startDate;
    if (endDate) query.endDate = endDate;

    const response = (await this.requestHikCentral(
      '/eventRecord/events',
      query,
    )) as Record<string, unknown>;

    let list: unknown[] = [];
    if (Array.isArray(response)) {
      list = response;
    } else if (response && Array.isArray(response.data)) {
      list = response.data as unknown[];
    } else if (
      response &&
      response.data &&
      Array.isArray((response.data as Record<string, unknown>).list)
    ) {
      list = (response.data as Record<string, unknown>).list as unknown[];
    } else if (response && Array.isArray(response.list)) {
      list = response.list as unknown[];
    }

    const events = list
      .map((item) => this.normalizeEvent(item as Record<string, unknown>))
      .filter((e): e is HikCentralEvent => e !== null);

    return { events, count: events.length };
  }

  async fetchEventsFromDb(
    startDate?: string,
    endDate?: string,
  ): Promise<{ events: HikCentralEvent[]; count: number }> {
    await this.loadConfig();
    this.assertEnabled();

    const pgSync = this.config.pgSync;
    if (!pgSync?.enabled) {
      throw new BadRequestException('PostgreSQL-синхронизация не включена');
    }

    const where: { eventTime?: { gte?: Date; lte?: Date } } = {};
    if (startDate || endDate) {
      where.eventTime = {};
      if (startDate)
        where.eventTime.gte = new Date(`${startDate}T00:00:00+05:00`);
      if (endDate)
        where.eventTime.lte = new Date(`${endDate}T23:59:59.999+05:00`);
    }

    const rows = await this.prisma.skudEvent.findMany({
      where,
      orderBy: { eventTime: 'asc' },
    });

    const events = rows
      .map((row) => this.normalizeEventFromDb(row, pgSync.mapping))
      .filter((e): e is HikCentralEvent => e !== null);

    return { events, count: events.length };
  }

  private normalizeEventFromDb(
    row: Record<string, unknown>,
    mapping?: Record<string, string>,
  ): HikCentralEvent | null {
    const map = (key: string): string | undefined => {
      const mappedKey = mapping?.[key] || key;
      const value = row[mappedKey];
      if (value instanceof Date) {
        return value.toISOString();
      }
      return typeof value === 'string' ? value : undefined;
    };

    const eventTimeStr =
      map('eventTime') ||
      (row.eventTime instanceof Date ? row.eventTime.toISOString() : undefined);
    if (!eventTimeStr) return null;

    const dt = new Date(eventTimeStr);
    if (isNaN(dt.getTime())) return null;

    const local = localAttendanceTime(eventTimeStr)!;
    const dateStr = map('eventDate')?.slice(0, 10) || local.date;
    const timeStr = map('eventTimeOnly') || local.time;

    let direction =
      map('direction') ||
      (this.isEntryDirection(map('directionIn'))
        ? 'entry'
        : this.isExitDirection(map('directionOut'))
          ? 'exit'
          : '');

    if (!direction) {
      const workStatus = (map('workStatus') || '').toLowerCase();
      if (
        workStatus.includes('регистрация') ||
        workStatus.includes('возврат') ||
        workStatus.includes('начало')
      ) {
        direction = 'entry';
      } else if (
        workStatus.includes('уход') ||
        workStatus.includes('окончание')
      ) {
        direction = 'exit';
      }
    }

    if (!direction) {
      direction = map('direction') || '';
    }

    return {
      personName:
        map('personName') ||
        `${map('lastName') || ''} ${map('firstName') || ''}`.trim(),
      personId: map('employeeId') || '',
      cardNo: map('cardNo') || '',
      date: dateStr,
      time: timeStr,
      eventTime: eventTimeStr,
      direction: direction.toLowerCase(),
      deviceName: map('deviceName') || map('readerName') || '',
      department: map('department') || map('peopleGroup') || '',
    };
  }

  private isEntryDirection(value?: string): boolean {
    if (!value) return false;
    return this.config.directionMapping.entry.some((x) =>
      value.toLowerCase().includes(x),
    );
  }

  private isExitDirection(value?: string): boolean {
    if (!value) return false;
    return this.config.directionMapping.exit.some((x) =>
      value.toLowerCase().includes(x),
    );
  }

  async fetchPersons(): Promise<{
    persons: HikCentralPerson[];
    count: number;
  }> {
    await this.loadConfig();
    this.assertEnabled();

    if (this.config.syncMode === 'pgsql') {
      const db = await this.fetchPersonsFromDb();
      const csv = this.fetchPersonsFromCsv();
      const map = new Map<string, HikCentralPerson>();
      for (const p of db.persons) {
        if (p.personId || p.cardNo) {
          map.set(p.personId || p.cardNo, p);
        }
      }
      for (const p of csv.persons) {
        const key = p.personId || p.cardNo;
        if (key && !map.has(key)) {
          map.set(key, p);
        }
      }
      const persons = Array.from(map.values());
      return { persons, count: persons.length };
    }

    const response = (await this.requestHikCentral('/person/findList', {
      pageNo: '1',
      pageSize: '1000',
    })) as Record<string, unknown>;

    let list: unknown[] = [];
    if (response && Array.isArray(response.data)) {
      list = response.data as unknown[];
    } else if (
      response &&
      response.data &&
      Array.isArray((response.data as Record<string, unknown>).list)
    ) {
      list = (response.data as Record<string, unknown>).list as unknown[];
    } else if (response && Array.isArray(response.list)) {
      list = response.list as unknown[];
    }

    const persons = list
      .map((item) => this.normalizePerson(item as Record<string, unknown>))
      .filter((p) => p.personName || p.personId);

    return { persons, count: persons.length };
  }

  private fetchPersonsFromCsv(): {
    persons: HikCentralPerson[];
    count: number;
  } {
    const watchPath = this.config.csvWatcher?.watchPath;
    const peoplePattern =
      this.config.csvWatcher?.peopleFilenamePattern || 'person';
    if (!watchPath) {
      return { persons: [], count: 0 };
    }

    const resolved = path.resolve(watchPath);
    if (!fs.existsSync(resolved)) {
      return { persons: [], count: 0 };
    }

    const processedDir = path.join(
      resolved,
      this.config.csvWatcher?.processedSubdir || 'processed',
    );
    const collectFiles = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.csv'))
        .map((e) => path.join(dir, e.name));
    };

    const files = [...collectFiles(resolved), ...collectFiles(processedDir)];

    const persons: HikCentralPerson[] = [];
    const seen = new Set<string>();

    for (const file of files) {
      if (!file.toLowerCase().includes(peoplePattern.toLowerCase())) {
        continue;
      }
      try {
        const content = fs.readFileSync(file, 'utf-8');
        const lines = content
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n')
          .split('\n')
          .filter((l) => l.trim());
        if (lines.length < 2) continue;

        const delimiter = this.detectCsvDelimiter(lines[0]);
        const headers = this.splitCsvLine(lines[0], delimiter).map((h) =>
          h.toLowerCase().trim(),
        );

        const personIdIdx = this.findCsvIndex(headers, [
          'personid',
          'идентификатор',
          'employeeid',
          'employeeno',
          'certno',
        ]);
        const personNameIdx = this.findCsvIndex(headers, [
          'personname',
          'имя человека',
          'фио',
          'имя',
          'name',
          'сотрудник',
        ]);
        const cardNoIdx = this.findCsvIndex(headers, [
          'cardno',
          'номер карты',
          'карта',
          'card',
          '№ карты',
        ]);
        const departmentIdx = this.findCsvIndex(headers, [
          'department',
          'департамент',
          'подразделение',
          'отдел',
          'dept',
          'org',
        ]);

        if (personNameIdx === -1 && personIdIdx === -1) continue;

        for (let i = 1; i < lines.length; i++) {
          const cells = this.splitCsvLine(lines[i], delimiter);
          const personId =
            personIdIdx >= 0 ? cells[personIdIdx]?.trim() || '' : '';
          const personName =
            personNameIdx >= 0 ? cells[personNameIdx]?.trim() || '' : '';
          const cardNo = cardNoIdx >= 0 ? cells[cardNoIdx]?.trim() || '' : '';
          const department =
            departmentIdx >= 0 ? cells[departmentIdx]?.trim() || '' : '';
          const key = personId || cardNo || `${personName}|${department}`;
          if (!key || seen.has(key)) continue;
          seen.add(key);
          persons.push({ personId, personName, cardNo, department, photo: '' });
        }
      } catch {
        // ignore single file errors
      }
    }

    return { persons, count: persons.length };
  }

  private detectCsvDelimiter(line: string): string {
    const counts = {
      ';': (line.match(/;/g) || []).length,
      ',': (line.match(/,/g) || []).length,
      '\t': (line.match(/\t/g) || []).length,
    };
    return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  private splitCsvLine(line: string, delimiter: string): string[] {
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

  private findCsvIndex(headers: string[], variants: string[]): number {
    for (const variant of variants) {
      const idx = headers.findIndex((h) => h.includes(variant.toLowerCase()));
      if (idx !== -1) return idx;
    }
    return -1;
  }

  async fetchPersonsFromDb(): Promise<{
    persons: HikCentralPerson[];
    count: number;
  }> {
    await this.loadConfig();
    this.assertEnabled();

    const pgSync = this.config.pgSync;
    if (!pgSync?.enabled) {
      throw new BadRequestException('PostgreSQL-синхронизация не включена');
    }

    const rows = await this.prisma.skudEvent.findMany({
      distinct: ['employeeId'],
      where: { employeeId: { not: null } },
      orderBy: { eventTime: 'desc' },
    });

    const persons = rows
      .map((row) => {
        const fullName =
          row.personName ||
          `${row.lastName || ''} ${row.firstName || ''}`.trim();
        return {
          personId: row.employeeId || '',
          cardNo: row.cardNo || '',
          personName: fullName,
          department: row.department || row.peopleGroup || '',
          photo: '',
        };
      })
      .filter((p) => p.personName || p.personId);

    return { persons, count: persons.length };
  }

  async aggregateTimesheet(
    startDate?: string,
    endDate?: string,
  ): Promise<{ records: TimesheetRecord[]; eventCount: number }> {
    await this.loadConfig();
    this.assertEnabled();
    const { events, count } = this.config.pgSync?.enabled
      ? await this.fetchEventsFromDb(startDate, endDate)
      : await this.fetchEvents(startDate, endDate);
    const byPersonDate: Record<string, HikCentralEvent[]> = {};

    events.forEach((ev) => {
      const key = `${ev.personId || ev.cardNo}|${ev.date}`;
      if (!byPersonDate[key]) {
        byPersonDate[key] = [];
      }
      byPersonDate[key].push(ev);
    });

    const records: TimesheetRecord[] = [];
    Object.values(byPersonDate).forEach((dayEvents) => {
      dayEvents.sort((a, b) => a.time.localeCompare(b.time));
      const entries = dayEvents.filter((e) => this.isEntry(e.direction));
      const exits = dayEvents.filter((e) => this.isExit(e.direction));
      if (!entries.length && !exits.length) return;

      const arrival = entries.length ? entries[0].time : '';
      const departure = exits.length ? exits[exits.length - 1].time : '';
      const breaks: { start: string; end: string; reason: string }[] = [];

      for (let i = 0; i < dayEvents.length - 1; i++) {
        const cur = dayEvents[i];
        const next = dayEvents[i + 1];
        if (this.isExit(cur.direction) && this.isEntry(next.direction)) {
          const gapMin =
            (new Date(`2000-01-01T${next.time}:00`).getTime() -
              new Date(`2000-01-01T${cur.time}:00`).getTime()) /
            60000;
          if (gapMin >= 10) {
            breaks.push({
              start: cur.time,
              end: next.time,
              reason: 'Обед/перерыв',
            });
          }
        }
      }

      records.push({
        personId: dayEvents[0].personId,
        cardNo: dayEvents[0].cardNo,
        personName: dayEvents[0].personName,
        date: dayEvents[0].date,
        arrival,
        departure,
        breaks,
        source: 'skud',
      });
    });

    return { records, eventCount: count };
  }

  private refreshSchedule(): void {
    const interval = Math.max(15, this.config.autoSyncIntervalMin || 60);
    const hour = Math.min(23, Math.max(0, this.config.morningFixHour || 9));

    this.addOrReplaceCron('hikcentral-auto-sync', `*/${interval} * * * *`, () =>
      this.autoSyncAttendance(),
    );

    this.addOrReplaceCron('hikcentral-fix-arrivals', `0 ${hour} * * *`, () =>
      this.fixArrivals(),
    );

    this.addOrReplaceCron('hikcentral-fix-departures', `0 ${hour} * * *`, () =>
      this.fixDepartures(),
    );
  }

  private addOrReplaceCron(
    name: string,
    cronTime: string,
    onTick: () => void | Promise<void>,
  ): void {
    try {
      this.schedulerRegistry.deleteCronJob(name);
    } catch {
      // job not exists yet
    }
    const job = new CronJob(cronTime, onTick, null, true, 'Asia/Almaty');
    this.schedulerRegistry.addCronJob(name, job);
    this.logger.debug(`Cron job "${name}" scheduled: ${cronTime}`);
  }

  async autoSyncAttendance(): Promise<void> {
    if (this.isSyncing || this.attendanceSyncInProgress) {
      this.logger.warn(
        'Предыдущая синхронизация СКУД ещё выполняется, пропускаем запуск',
      );
      return;
    }

    this.isSyncing = true;
    this.logger.log('Автоматическая синхронизация СКУД запущена по расписанию');

    try {
      await this.loadConfig();
      if (!this.config.enabled) {
        this.logger.debug(
          'HikCentral integration is disabled, skipping auto-sync',
        );
        return;
      }
      if (this.config.mockMode) {
        this.logger.debug('HikCentral is in mock mode, skipping auto-sync');
        return;
      }
      const now = new Date();
      const startOfMonth = this.formatDateLocal(
        new Date(now.getFullYear(), now.getMonth(), 1),
      );
      const endOfMonth = this.formatDateLocal(
        new Date(now.getFullYear(), now.getMonth() + 1, 0),
      );
      let result: { created: number; updated: number; skipped: number };

      if (this.config.syncMode === 'pgsql') {
        result = await this.syncAttendanceFromDb(
          startOfMonth,
          endOfMonth,
          'merge',
        );
      } else if (this.config.syncMode === 'bumblebee') {
        result = await this.syncAttendance(startOfMonth, endOfMonth, 'merge');
      } else {
        this.logger.debug(
          `HikCentral syncMode is ${this.config.syncMode}, skipping auto-sync`,
        );
        return;
      }
      this.logger.log(
        `Автоматическая синхронизация СКУД завершена: создано ${result.created}, обновлено ${result.updated}, пропущено ${result.skipped}`,
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Ошибка автоматической синхронизации СКУД: ${message}`);
    } finally {
      this.isSyncing = false;
    }
  }

  async syncAttendance(
    startDate?: string,
    endDate?: string,
    mode: 'merge' | 'overwrite' = 'overwrite',
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    await this.loadConfig();
    if (!this.config.enabled) {
      throw new BadRequestException('HikCentral integration is disabled');
    }
    if (this.config.mockMode) {
      throw new BadRequestException(
        'Синхронизация attendance недоступна в demo-режиме',
      );
    }
    if (this.config.syncMode !== 'bumblebee') {
      throw new BadRequestException(
        `Bumblebee sync не настроен. Текущий режим: ${this.config.syncMode}`,
      );
    }

    const s = startDate || this.formatDateLocal(new Date());
    const e = endDate || s;

    if (this.attendanceSyncInProgress) {
      throw new BadRequestException('Синхронизация СКУД уже выполняется');
    }
    this.attendanceSyncInProgress = true;
    let browser: Browser | undefined;
    try {
      const session = await this.loginToBumblebee();
      browser = session.browser;
      const { page, sid } = session;
      const records = await this.fetchBumblebeeTransactions(page, sid, s, e);
      await this.persistTransactionEvents(records);
      if (mode === 'overwrite') {
        await this.clearPreviousSkudRecords(s, e);
      }
      return await this.saveTransactionRecords(records, mode === 'merge');
    } finally {
      this.attendanceSyncInProgress = false;
      await browser?.close();
    }
  }

  async syncAttendanceReport(
    startDate?: string,
    endDate?: string,
    mode: 'merge' | 'overwrite' = 'overwrite',
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    await this.loadConfig();
    if (!this.config.enabled) {
      throw new BadRequestException('HikCentral integration is disabled');
    }
    if (this.config.mockMode) {
      throw new BadRequestException(
        'Синхронизация attendance недоступна в demo-режиме',
      );
    }
    if (this.config.syncMode !== 'bumblebee') {
      throw new BadRequestException(
        `Bumblebee sync не настроен. Текущий режим: ${this.config.syncMode}`,
      );
    }

    const s = startDate || this.formatDateLocal(new Date());
    const e = endDate || s;

    const { page, browser, sid } = await this.loginToBumblebee();

    try {
      const records = await this.fetchBumblebeeAttendanceReport(
        page,
        sid,
        s,
        e,
      );
      if (mode === 'overwrite') {
        await this.clearPreviousSkudRecords(s, e);
      }
      const result = await this.saveAttendanceRecords(records);
      await browser.close();
      return result;
    } catch (err) {
      await browser.close();
      throw err;
    }
  }

  async syncAttendanceFromDb(
    startDate?: string,
    endDate?: string,
    mode: 'merge' | 'overwrite' = 'overwrite',
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    await this.loadConfig();
    if (!this.config.enabled) {
      throw new BadRequestException('HikCentral integration is disabled');
    }
    if (this.config.mockMode) {
      throw new BadRequestException(
        'Синхронизация attendance недоступна в demo-режиме',
      );
    }
    if (this.config.syncMode !== 'pgsql') {
      throw new BadRequestException(
        `PostgreSQL sync не настроен. Текущий режим: ${this.config.syncMode}`,
      );
    }

    const s = startDate || this.formatDateLocal(new Date());
    const e = endDate || s;

    const { records } = await this.aggregateTimesheet(s, e);

    if (mode === 'overwrite') {
      await this.clearPreviousSkudRecords(s, e);
    }

    return this.saveDbRecords(records);
  }

  private formatDateLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatTimeLocal(isoString: string): string {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return '';
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  private computeAttendanceHours(
    arrival: string,
    departure: string,
  ): number | undefined {
    return creditedHours(arrival, departure);
  }

  private async loginToBumblebee(): Promise<{
    page: Page;
    browser: Browser;
    sid: string;
  }> {
    return this.integrationsService.openHikCentralSession(this.config);
  }
  private async openAttendanceTimeCard(page: Page): Promise<void> {
    await page.locator('text=Присутствие').first().click();
    await page.waitForTimeout(3000);

    const dailyReport = page
      .locator(
        '.el-submenu__title:has-text("Ежедневный отчет"), [title="Ежедневный отчет"]',
      )
      .first();
    if ((await dailyReport.count()) > 0) {
      await dailyReport.click();
      await page.waitForTimeout(2000);
    }

    await page.evaluate(() => {
      const items = Array.from(
        document.querySelectorAll('.el-menu-item, .func-name, [title]'),
      );
      const el = items.find((e) =>
        (e.textContent || '').includes('Карта общего времени'),
      );
      if (el) {
        (el as HTMLElement).click();
      }
    });
    await page.waitForTimeout(8000);
  }

  private async fetchBumblebeeAttendanceReport(
    page: Page,
    sid: string,
    startDate: string,
    endDate: string,
  ): Promise<BumblebeeAttendanceRecord[]> {
    const beginTime = `${startDate}T00:00:00+05:00`;
    const endTime = `${endDate}T23:59:59+05:00`;

    const allRecords: BumblebeeAttendanceRecord[] = [];
    let pageIndex = 1;
    const pageSize = 10000;

    while (true) {
      const body = JSON.stringify({
        AttendanceReportRequest: {
          PageIndex: pageIndex,
          PageSize: pageSize,
          QueryInfo: {
            PersonID: [],
            BeginTime: beginTime,
            EndTime: endTime,
            SortInfo: { SortField: 1, SortType: 1 },
            ReportCycle: 1,
            ReportType: 1,
          },
        },
      });

      const resp = await page.evaluate(
        async ({ sid: s, body: b }: { sid: string; body: string }) => {
          const r = await fetch(
            `/ISAPI/Bumblebee/AttendancePlugin/V1/Report?MT=GET&SID=${s}`,
            {
              method: 'POST',
              credentials: 'include',
              signal: AbortSignal.timeout(30000),
              headers: { 'Content-Type': 'application/json' },
              body: b,
            },
          );
          return { status: r.status, text: await r.text() };
        },
        { sid, body },
      );

      if (resp.status !== 200) {
        throw new BadRequestException(
          `HikCentral Report API вернул ${resp.status}`,
        );
      }

      const data = JSON.parse(resp.text) as {
        ResponseStatus?: {
          ErrorCode?: number;
          ErrorModule?: number;
          Data?: {
            Record?: BumblebeeAttendanceRecord[];
            NextPage?: number;
            PageIndex?: number;
            PageSize?: number;
            RecordAllCount?: number;
          };
        };
      };

      if (data.ResponseStatus?.ErrorCode !== 0) {
        throw new BadRequestException(
          `HikCentral Report API ошибка: ${JSON.stringify(data.ResponseStatus)}`,
        );
      }

      const records = data.ResponseStatus?.Data?.Record || [];
      allRecords.push(...records);

      const totalCount = data.ResponseStatus?.Data?.RecordAllCount ?? 0;
      console.log(
        `HikCentral report page ${pageIndex}: ${records.length} records, total so far ${allRecords.length}, totalCount ${totalCount}`,
      );

      const nextPage = data.ResponseStatus?.Data?.NextPage;
      const hasMorePages = nextPage && nextPage > pageIndex;
      const likelyHasMore =
        records.length === pageSize ||
        (totalCount > 0 && allRecords.length < totalCount);

      if (records.length === 0 || (!hasMorePages && !likelyHasMore)) {
        break;
      }

      pageIndex = hasMorePages ? nextPage : pageIndex + 1;

      if (pageIndex > 100) {
        console.warn(
          `HikCentral report pagination stopped at page ${pageIndex} to avoid infinite loop`,
        );
        break;
      }
    }

    return allRecords;
  }

  private async fetchBumblebeeTransactions(
    page: Page,
    sid: string,
    startDate: string,
    endDate: string,
  ): Promise<BumblebeeTransactionRecord[]> {
    const beginTime = `${startDate}T00:00:00+05:00`;
    const endTime = `${endDate}T23:59:59+05:00`;

    const allRecords: BumblebeeTransactionRecord[] = [];
    let pageIndex = 1;
    const pageSize = 10000;

    while (true) {
      const body = JSON.stringify({
        RecordRequest: {
          PageIndex: pageIndex,
          PageSize: pageSize,
          QueryInfo: {
            SortInfo: { SortField: 1, SortType: 1 },
            BeginTime: beginTime,
            EndTime: endTime,
            PersonID: [],
            RecordType: 1,
          },
        },
      });

      const resp = await page.evaluate(
        async ({ sid: s, body: b }: { sid: string; body: string }) => {
          const r = await fetch(
            `/ISAPI/Bumblebee/AttendancePlugin/V1/Record?MT=GET&SID=${s}`,
            {
              method: 'POST',
              credentials: 'include',
              signal: AbortSignal.timeout(30000),
              headers: { 'Content-Type': 'application/json' },
              body: b,
            },
          );
          return { status: r.status, text: await r.text() };
        },
        { sid, body },
      );

      if (resp.status !== 200) {
        throw new BadRequestException(
          `HikCentral Transactions API вернул ${resp.status}`,
        );
      }

      const data = JSON.parse(resp.text) as {
        ResponseStatus?: {
          ErrorCode?: number;
          ErrorModule?: number;
          Data?: {
            OriginalRecord?: BumblebeeTransactionRecord[];
            NextPage?: number;
            PageIndex?: number;
            PageSize?: number;
            RecordAllCount?: number;
          };
        };
      };

      if (data.ResponseStatus?.ErrorCode !== 0) {
        throw new BadRequestException(
          `HikCentral Transactions API ошибка: ${JSON.stringify(data.ResponseStatus)}`,
        );
      }

      const records = data.ResponseStatus?.Data?.OriginalRecord || [];
      allRecords.push(...records);

      const totalCount = data.ResponseStatus?.Data?.RecordAllCount ?? 0;
      console.log(
        `HikCentral transactions page ${pageIndex}: ${records.length} records, total so far ${allRecords.length}, totalCount ${totalCount}`,
      );

      const nextPage = data.ResponseStatus?.Data?.NextPage;
      const hasMorePages = nextPage && nextPage > pageIndex;
      const likelyHasMore =
        records.length === pageSize ||
        (totalCount > 0 && allRecords.length < totalCount);

      if (records.length === 0 || (!hasMorePages && !likelyHasMore)) {
        break;
      }

      pageIndex = hasMorePages ? nextPage : pageIndex + 1;

      if (pageIndex > 100) {
        console.warn(
          `HikCentral transactions pagination stopped at page ${pageIndex} to avoid infinite loop`,
        );
        break;
      }
    }

    return allRecords;
  }

  private async persistTransactionEvents(
    records: BumblebeeTransactionRecord[],
  ) {
    const data: Prisma.SkudEventCreateManyInput[] = [];
    for (const record of records) {
      const local = localAttendanceTime(record.SwipeTime);
      if (!local || !record.PersonInfo?.EmployeeID) continue;
      const id = createHash('sha256')
        .update(
          JSON.stringify([
            record.PersonInfo.EmployeeID,
            new Date(record.SwipeTime).toISOString(),
            record.AttendancePointID,
            record.SwipeType,
          ]),
        )
        .digest('hex');
      data.push({
        id,
        employeeId: String(record.PersonInfo.EmployeeID),
        eventTime: new Date(record.SwipeTime),
        eventDate: new Date(local.date + 'T00:00:00Z'),
        eventTimeOnly: local.time,
        personName: record.PersonInfo.FullName,
        department: record.PersonInfo.DepartmentName,
        readerName: record.AttendancePointName,
        direction: 'unknown',
        rawData: {
          source: 'hikcentral_bumblebee',
          swipeType: record.SwipeType,
        },
      });
    }
    for (let index = 0; index < data.length; index += 500) {
      await this.prisma.skudEvent.createMany({
        data: data.slice(index, index + 500),
        skipDuplicates: true,
      });
    }
  }

  private aggregateTransactionsByDay(records: BumblebeeTransactionRecord[]) {
    const days = new Map<
      string,
      {
        arrival: string;
        departure: string;
        personId: string;
        fullName: string;
        employeeId: string;
        dateStr: string;
        events: AttendanceEvent[];
      }
    >();
    for (const record of records) {
      const local = localAttendanceTime(record.SwipeTime);
      const employeeId = record.PersonInfo?.EmployeeID;
      if (!local || !employeeId) continue;
      const key = employeeId + '|' + local.date;
      let day = days.get(key);
      if (!day) {
        day = {
          arrival: '',
          departure: '',
          personId: String(record.PersonInfo.PersonID),
          fullName: record.PersonInfo.FullName,
          employeeId,
          dateStr: local.date,
          events: [],
        };
        days.set(key, day);
      }
      const code = String(record.SwipeType).toLowerCase();
      const direction = this.config.directionMapping.entry.includes(code)
        ? 'entry'
        : this.config.directionMapping.exit.includes(code)
          ? 'exit'
          : 'unknown';
      day.events.push({
        time: local.time,
        direction,
        device: record.AttendancePointName,
      });
    }
    for (const day of days.values()) {
      const analysis = analyzeAttendance(day.events, {
        date: day.dateStr,
        directionMode: this.config.attendanceDirectionMode,
      });
      day.arrival = analysis.firstEntry || '';
      day.departure = analysis.lastExit || '';
    }
    return days;
  }

  private async saveDbRecords(records: TimesheetRecord[]): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const rec of records) {
      const identifier = rec.personId || rec.cardNo;
      if (!identifier) {
        skipped++;
        continue;
      }

      const person = await this.prisma.person.findFirst({
        where: {
          OR: [
            { iin: identifier },
            { legacyId: identifier },
            ...(rec.cardNo ? [{ cardNumber: rec.cardNo }] : []),
          ],
        },
        include: { department: true },
      });

      if (!person) {
        skipped++;
        continue;
      }

      if (person.status === 'fired') {
        skipped++;
        continue;
      }

      if (
        person.department &&
        EXCLUDED_SKUD_DEPARTMENTS.includes(person.department.name)
      ) {
        skipped++;
        continue;
      }

      const arrival = rec.arrival;
      const departure = rec.departure;
      const actualHours = this.computeAttendanceHours(arrival, departure);
      const dateUtc = new Date(`${rec.date}T00:00:00Z`);
      const plan = await this.prisma.employeeSchedule.findUnique({
        where: { personId_date: { personId: person.id, date: dateUtc } },
      });
      const hours = creditedHours(arrival, departure, plan || undefined);
      const comment = JSON.stringify({
        arrival,
        departure,
        actualHours,
        breaks: rec.breaks || [],
        note: 'Загружено из HikCentral (PostgreSQL события)',
      });

      if (await this.isClosedDate(dateUtc, person.departmentId)) {
        skipped++;
        continue;
      }
      const existing = await this.prisma.timesheetRecord.findFirst({
        where: { personId: person.id, date: dateUtc },
      });

      if (existing) {
        await this.prisma.timesheetRecord.update({
          where: { id: existing.id },
          data: {
            arrival,
            departure,
            hours,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        updated++;
      } else {
        await this.prisma.timesheetRecord.create({
          data: {
            personId: person.id,
            date: dateUtc,
            arrival,
            departure,
            hours,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        created++;
      }
    }

    return { created, updated, skipped, total: records.length };
  }

  private async saveTransactionRecords(
    records: BumblebeeTransactionRecord[],
    preserveManual = false,
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    const aggregated = this.aggregateTransactionsByDay(records);
    let created = 0;
    let updated = 0;
    let skipped = 0;

    const unmatchedEmployeeIds: string[] = [];

    for (const day of aggregated.values()) {
      const person = await this.resolvePersonByEmployeeIdOrName(
        day.employeeId,
        day.fullName,
      );

      if (!person) {
        skipped++;
        if (
          unmatchedEmployeeIds.length < 20 &&
          !unmatchedEmployeeIds.includes(day.employeeId)
        ) {
          unmatchedEmployeeIds.push(day.employeeId);
        }
        continue;
      }

      if (person.status === 'fired') {
        skipped++;
        continue;
      }

      if (
        person.department &&
        EXCLUDED_SKUD_DEPARTMENTS.includes(person.department.name)
      ) {
        skipped++;
        continue;
      }

      const arrival = day.arrival;
      const departure = day.departure;
      const plan = await this.prisma.employeeSchedule.findUnique({
        where: {
          personId_date: {
            personId: person.id,
            date: new Date(day.dateStr + 'T00:00:00Z'),
          },
        },
      });
      const analysis = analyzeAttendance(day.events, {
        date: day.dateStr,
        directionMode: this.config.attendanceDirectionMode,
        plan: plan || undefined,
        isWorking: plan?.isWorking,
      });
      const actualHours =
        analysis.workedMin === null ? undefined : analysis.workedMin / 60;
      const dateUtc = new Date(`${day.dateStr}T00:00:00Z`);
      const hours = attendanceCredit(analysis, plan || undefined);
      const comment = JSON.stringify({
        arrival,
        departure,
        actualHours,
        breaks: analysis.intervals.map((interval) => ({
          start: interval.exitTime,
          end: interval.entryTime,
          earlyLunchMin: interval.earlyLunchMin,
          reason:
            interval.kind === 'lunch'
              ? 'Обед'
              : interval.kind === 'early_lunch'
                ? 'Ранний выход на обед'
                : 'Перерыв',
        })),
        attendance: {
          version: 1,
          directionMode: this.config.attendanceDirectionMode || 'explicit',
          events: day.events,
        },
        note: 'Загружено из HikCentral (транзакции)',
      });

      if (await this.isClosedDate(dateUtc, person.departmentId)) {
        skipped++;
        continue;
      }
      const existing = await this.prisma.timesheetRecord.findFirst({
        where: { personId: person.id, date: dateUtc },
      });

      if (preserveManual && existing && existing.source !== 'hikcentral') {
        skipped++;
        continue;
      }

      if (existing) {
        await this.prisma.timesheetRecord.update({
          where: { id: existing.id },
          data: {
            arrival,
            departure: departure || null,
            hours: hours ?? null,
            breaks: analysis.breakMin,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        updated++;
      } else {
        await this.prisma.timesheetRecord.create({
          data: {
            personId: person.id,
            date: dateUtc,
            arrival,
            departure: departure || null,
            hours: hours ?? null,
            breaks: analysis.breakMin,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        created++;
      }
    }

    if (unmatchedEmployeeIds.length > 0) {
      this.logger.warn(
        `HikCentral transactions: не удалось сопоставить сотрудников: ${unmatchedEmployeeIds.join(', ')}`,
      );
    }

    return { created, updated, skipped, total: aggregated.size };
  }

  private closedPeriodCache?: {
    expiresAt: number;
    periods: { year: number; month: number; departmentId: string | null }[];
  };
  private async isClosedDate(date: Date, departmentId?: string | null) {
    if (
      !this.closedPeriodCache ||
      this.closedPeriodCache.expiresAt < Date.now()
    )
      this.closedPeriodCache = {
        expiresAt: Date.now() + 5000,
        periods: await this.prisma.timesheetClosure.findMany({
          where: { status: 'closed' },
          select: { year: true, month: true, departmentId: true },
        }),
      };
    return this.closedPeriodCache.periods.some(
      (period) =>
        period.year === date.getUTCFullYear() &&
        period.month === date.getUTCMonth() + 1 &&
        (!period.departmentId || period.departmentId === departmentId),
    );
  }

  private async clearPreviousSkudRecords(
    startDate: string,
    endDate: string,
  ): Promise<{ deleted: number }> {
    const start = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T23:59:59.999Z`);
    const closed = await this.prisma.timesheetClosure.findMany({
      where: { status: 'closed' },
    });
    const result = await this.prisma.timesheetRecord.deleteMany({
      where: {
        date: { gte: start, lte: end },
        AND: closed.map((period) => ({
          NOT: {
            date: {
              gte: new Date(Date.UTC(period.year, period.month - 1, 1)),
              lt: new Date(Date.UTC(period.year, period.month, 1)),
            },
            ...(period.departmentId
              ? {
                  OR: [
                    { departmentId: period.departmentId },
                    { person: { departmentId: period.departmentId } },
                  ],
                }
              : {}),
          },
        })),
        OR: [
          { source: 'hikcentral' },
          {
            AND: [
              { source: 'manual' },
              {
                comment: {
                  contains: 'Загружено из',
                },
              },
            ],
          },
        ],
      },
    });
    if (result.count > 0) {
      console.log(
        `Cleared ${result.count} previous SKUD records for ${startDate}..${endDate}`,
      );
    }
    return { deleted: result.count };
  }

  private normalizeFullName(name?: string): string {
    return (name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  private async resolvePersonByEmployeeIdOrName(
    employeeId: string,
    fullName?: string,
  ) {
    const person = await this.prisma.person.findFirst({
      where: {
        OR: [
          { iin: employeeId },
          { legacyId: employeeId },
          { cardNumber: employeeId },
        ],
      },
      include: { department: true },
    });
    if (person) return person;

    if (!fullName) return null;
    const normalized = this.normalizeFullName(fullName);
    if (!normalized) return null;

    const allPeople = await this.prisma.person.findMany({
      include: { department: true },
    });
    return (
      allPeople.find((p) => this.normalizeFullName(p.name) === normalized) ||
      null
    );
  }

  private async saveAttendanceRecords(
    records: BumblebeeAttendanceRecord[],
  ): Promise<{
    created: number;
    updated: number;
    skipped: number;
    total: number;
  }> {
    let created = 0;
    let updated = 0;
    let skipped = 0;
    const unmatchedEmployeeIds: string[] = [];

    for (const rec of records) {
      const employeeId = rec.PersonInfo?.EmployeeID;
      if (!employeeId) {
        skipped++;
        continue;
      }

      const person = await this.resolvePersonByEmployeeIdOrName(
        employeeId,
        rec.PersonInfo?.FullName,
      );

      if (!person) {
        skipped++;
        if (
          unmatchedEmployeeIds.length < 20 &&
          !unmatchedEmployeeIds.includes(employeeId)
        ) {
          unmatchedEmployeeIds.push(employeeId);
        }
        continue;
      }

      if (person.status === 'fired') {
        skipped++;
        continue;
      }

      if (
        person.department &&
        EXCLUDED_SKUD_DEPARTMENTS.includes(person.department.name)
      ) {
        skipped++;
        continue;
      }

      const dateStr = rec.Date;
      const base = rec.AttendanceBaseInfo || {};
      let beginTime = base.BeginTime;
      let endTime = base.EndTime;

      if (!beginTime && rec.AttendanceDetailInfo?.RecordTime?.length) {
        const rt = rec.AttendanceDetailInfo.RecordTime[0];
        beginTime = rt.BeginTime;
        endTime = rt.EndTime;
      }

      if (!beginTime || beginTime.startsWith('0000-00-00')) {
        continue;
      }

      const arrival = this.formatTimeLocal(beginTime);
      const departure =
        endTime && !endTime.startsWith('0000-00-00')
          ? this.formatTimeLocal(endTime)
          : '';
      const actualHours = this.computeAttendanceHours(arrival, departure);
      const dateUtc = new Date(`${dateStr}T00:00:00Z`);
      const plan = await this.prisma.employeeSchedule.findUnique({
        where: { personId_date: { personId: person.id, date: dateUtc } },
      });
      const hours = creditedHours(arrival, departure, plan || undefined);
      const comment = JSON.stringify({
        arrival,
        departure,
        actualHours,
        breaks: [],
        note: 'Загружено из HikCentral',
      });

      if (await this.isClosedDate(dateUtc, person.departmentId)) {
        skipped++;
        continue;
      }
      const existing = await this.prisma.timesheetRecord.findFirst({
        where: { personId: person.id, date: dateUtc },
      });

      if (existing) {
        await this.prisma.timesheetRecord.update({
          where: { id: existing.id },
          data: {
            arrival,
            departure,
            hours,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        updated++;
      } else {
        await this.prisma.timesheetRecord.create({
          data: {
            personId: person.id,
            date: dateUtc,
            arrival,
            departure,
            hours,
            type: 'work',
            comment,
            source: 'hikcentral',
            departmentId: person.departmentId,
          },
        });
        created++;
      }
    }

    if (unmatchedEmployeeIds.length > 0) {
      this.logger.warn(
        `HikCentral attendance report: не удалось сопоставить сотрудников: ${unmatchedEmployeeIds.join(', ')}`,
      );
    }

    return { created, updated, skipped, total: records.length };
  }

  private async fetchBumblebeePeopleAndGroups(): Promise<{
    groups: Array<{ BaseInfo?: { Name?: string } }>;
    people: Array<{
      id: string;
      firstName: string;
      lastName: string;
      department: string;
      fullName: string;
      photo: string;
    }>;
  }> {
    const { page, browser, sid: loginSid } = await this.loginToBumblebee();
    try {
      const groupsResp = await page.evaluate(async (sid: string) => {
        const r = await fetch(
          '/ISAPI/Bumblebee/Platform/V0/PersonCredential/PersonGroups?MT=GET&SID=' +
            sid,
          {
            method: 'POST',
            credentials: 'include',
            signal: AbortSignal.timeout(30000),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              PersonGroupRequest: { SearchCriteria: { DepthTraversal: 1 } },
            }),
          },
        );
        return r.text();
      }, loginSid);
      const groupsData: {
        ResponseStatus?: {
          Data?: {
            PersonGroupList?: {
              PersonGroup?: Array<{ BaseInfo?: { Name?: string } }>;
            };
          };
        };
      } = JSON.parse(groupsResp) as {
        ResponseStatus?: {
          Data?: {
            PersonGroupList?: {
              PersonGroup?: Array<{ BaseInfo?: { Name?: string } }>;
            };
          };
        };
      };
      const groups =
        groupsData?.ResponseStatus?.Data?.PersonGroupList?.PersonGroup || [];

      await page.route(
        /\/PersonCredential\/Persons\?MT=GET/,
        async (route, request) => {
          if (request.method() === 'POST') {
            const postData = request.postData() || '{}';
            let body: Record<string, unknown>;
            try {
              body = JSON.parse(postData) as Record<string, unknown>;
            } catch {
              body = {};
            }
            if (body.PersonListRequest) {
              (body.PersonListRequest as Record<string, unknown>).PageSize =
                1000;
              (body.PersonListRequest as Record<string, unknown>).PageIndex = 1;
            }
            await route.continue({
              postData: JSON.stringify(body),
              headers: {
                ...request.headers(),
                'Content-Type': 'application/json',
              },
            });
          } else {
            await route.continue();
          }
        },
      );

      await page.locator('text=Человек').first().click();
      await page.waitForTimeout(10000);

      await page.evaluate(async () => {
        const wrapper = document.querySelector('.el-table__body-wrapper');
        if (wrapper) {
          for (let i = 0; i < 20; i++) {
            wrapper.scrollTop = wrapper.scrollHeight;
            await new Promise((r) => setTimeout(r, 400));
          }
        }
      });
      await page.waitForTimeout(2000);

      const people = await page.evaluate(() => {
        const rows = document.querySelectorAll('.el-table__row');
        const result: Array<{
          id: string;
          firstName: string;
          lastName: string;
          department: string;
          fullName: string;
          photoUrl: string;
        }> = [];
        rows.forEach((row) => {
          const cells = row.querySelectorAll('td');
          if (cells.length < 6) return;
          const img = cells[1]?.querySelector('img');
          const photoUrl = img?.src || '';
          const id = cells[2]?.textContent?.trim() || '';
          const firstName = cells[3]?.textContent?.trim() || '';
          const lastName = cells[4]?.textContent?.trim() || '';
          const department = cells[5]?.textContent?.trim() || '';
          if (id && firstName) {
            result.push({
              id,
              firstName,
              lastName,
              department,
              fullName: `${firstName} ${lastName}`.trim(),
              photoUrl,
            });
          }
        });
        return result;
      });

      for (const p of people) {
        if (!p.photoUrl || !p.photoUrl.startsWith('http')) {
          continue;
        }
        try {
          const base64 = await page.evaluate(async (url: string) => {
            try {
              const r = await fetch(url, { credentials: 'include' });
              if (!r.ok) return '';
              const blob = await r.blob();
              return await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () =>
                  resolve((reader.result as string) || '');
                reader.readAsDataURL(blob);
              });
            } catch {
              return '';
            }
          }, p.photoUrl);
          (p as { photoUrl: string; photo?: string }).photo =
            base64 || p.photoUrl;
        } catch {
          (p as { photoUrl: string; photo?: string }).photo = p.photoUrl;
        }
      }

      await browser.close();
      return {
        groups,
        people: people.map((p) => ({
          id: p.id,
          firstName: p.firstName,
          lastName: p.lastName,
          department: p.department,
          fullName: p.fullName,
          photo: (p as { photoUrl: string; photo?: string }).photo || '',
        })),
      };
    } catch (e) {
      await browser.close();
      throw e;
    }
  }

  async fixArrivals(): Promise<void> {
    await this.loadConfig();
    if (!this.canAutoFix()) return;

    const today = new Date();
    this.logger.log(
      'Фиксация утреннего прихода за ' + this.formatDateLocal(today),
    );
    await this.fixBoundary(today, 'entry', true);
  }

  async fixDepartures(): Promise<void> {
    await this.loadConfig();
    if (!this.canAutoFix()) return;

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    this.logger.log(
      'Фиксация вечернего ухода за ' + this.formatDateLocal(yesterday),
    );
    await this.fixBoundary(yesterday, 'exit', false);
  }

  private canAutoFix(): boolean {
    if (!this.config.enabled) {
      this.logger.debug(
        'HikCentral integration is disabled, skipping boundary fix',
      );
      return false;
    }
    if (this.config.mockMode) {
      this.logger.debug('HikCentral is in mock mode, skipping boundary fix');
      return false;
    }
    if (
      this.config.syncMode !== 'bumblebee' &&
      this.config.syncMode !== 'pgsql'
    ) {
      this.logger.debug(
        `HikCentral syncMode is ${this.config.syncMode}, skipping boundary fix`,
      );
      return false;
    }
    return true;
  }

  private async fixBoundary(
    date: Date,
    direction: 'entry' | 'exit',
    isFirst: boolean,
  ): Promise<void> {
    const dateStr = this.formatDateLocal(date);
    const start = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      0,
      0,
      0,
      0,
    );
    const end = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      23,
      59,
      59,
      999,
    );

    const events = await this.prisma.skudEvent.findMany({
      where: {
        eventDate: { gte: start, lte: end },
        direction,
      },
      orderBy: { eventTime: 'asc' },
    });

    if (events.length === 0) {
      this.logger.debug(`Нет событий ${direction} за ${dateStr}`);
      return;
    }

    const people = await this.prisma.person.findMany({
      include: { department: { include: { organization: true } } },
    });

    const peopleByKey = new Map<string, (typeof people)[0]>();
    for (const p of people) {
      peopleByKey.set(p.id, p);
      if (p.iin) peopleByKey.set(p.iin, p);
      if (p.cardNumber) peopleByKey.set(p.cardNumber, p);
      peopleByKey.set(p.name.toLowerCase().trim(), p);
    }

    const resolvePerson = (event: (typeof events)[0]) => {
      if (event.employeeId) {
        const byId = peopleByKey.get(event.employeeId);
        if (byId) return byId;
      }
      if (event.cardNo) {
        const byCard = peopleByKey.get(event.cardNo);
        if (byCard) return byCard;
      }
      if (event.personName) {
        const byName = peopleByKey.get(event.personName.toLowerCase().trim());
        if (byName) return byName;
      }
      return null;
    };

    const eventsByPerson = new Map<string, typeof events>();
    for (const e of events) {
      const person = resolvePerson(e);
      if (!person) continue;
      if (!eventsByPerson.has(person.id)) eventsByPerson.set(person.id, []);
      eventsByPerson.get(person.id)!.push(e);
    }

    let updated = 0;
    let created = 0;

    for (const [personId, personEvents] of eventsByPerson.entries()) {
      const person = peopleByKey.get(personId);
      if (!person) continue;

      const targetEvent = isFirst
        ? personEvents[0]
        : personEvents[personEvents.length - 1];
      if (!targetEvent?.eventTimeOnly) continue;

      if (await this.isClosedDate(start, person.departmentId)) continue;
      const existing = await this.prisma.timesheetRecord.findFirst({
        where: { personId, date: { gte: start, lte: end } },
      });

      if (existing) {
        const data: Prisma.TimesheetRecordUpdateInput = {};
        if (direction === 'entry') data.arrival = targetEvent.eventTimeOnly;
        else data.departure = targetEvent.eventTimeOnly;

        if (Object.keys(data).length > 0) {
          await this.prisma.timesheetRecord.update({
            where: { id: existing.id },
            data,
          });
          updated++;
        }
      } else {
        const hours = this.computeAttendanceHours(
          direction === 'entry' ? targetEvent.eventTimeOnly : '',
          direction === 'exit' ? targetEvent.eventTimeOnly : '',
        );
        await this.prisma.timesheetRecord.create({
          data: {
            personId,
            departmentId: person.departmentId,
            date: start,
            arrival: direction === 'entry' ? targetEvent.eventTimeOnly : null,
            departure: direction === 'exit' ? targetEvent.eventTimeOnly : null,
            hours: hours ?? 0,
            source: 'SKUD_AUTO_FIX',
          },
        });
        created++;
      }
    }

    this.logger.log(
      `Фиксация ${direction} за ${dateStr} завершена: создано ${created}, обновлено ${updated}`,
    );
  }
}
