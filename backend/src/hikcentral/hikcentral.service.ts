import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as http from 'http';
import * as https from 'https';
import { URL } from 'url';

export interface HikCentralConfig {
  enabled: boolean;
  baseUrl: string;
  apiPath: string;
  authType: 'basic' | 'apikey' | 'none';
  username: string;
  password: string;
  apiKey: string;
  apiKeyHeader: string;
  mockMode: boolean;
  rejectUnauthorized: boolean;
  directionMapping: { entry: string[]; exit: string[] };
}

export interface HikCentralPerson {
  personId: string;
  cardNo: string;
  personName: string;
  department: string;
  photo: string;
}

export interface HikCentralEvent {
  personName: string;
  personId: string;
  cardNo: string;
  date: string;
  time: string;
  eventTime?: string;
  direction: string;
  deviceName: string;
}

export interface TimesheetRecord {
  personId: string;
  cardNo: string;
  personName: string;
  date: string;
  arrival: string;
  departure: string;
  breaks: { start: string; end: string; reason: string }[];
  source: string;
}

@Injectable()
export class HikcentralService {
  private readonly config: HikCentralConfig;

  constructor(private readonly configService: ConfigService) {
    const toBool = (value: unknown): boolean =>
      value === true || String(value).toLowerCase() === 'true';

    this.config = {
      enabled: toBool(this.configService.get('HIKCENTRAL_ENABLED')),
      baseUrl:
        this.configService.get<string>('HIKCENTRAL_BASE_URL') ??
        'https://hikcentral.example.com',
      apiPath: this.configService.get<string>('HIKCENTRAL_API_PATH') ?? '/artemis/api/acs/v1',
      authType: (this.configService.get<string>('HIKCENTRAL_AUTH_TYPE') as HikCentralConfig['authType']) ?? 'basic',
      username: this.configService.get<string>('HIKCENTRAL_USERNAME') ?? '',
      password: this.configService.get<string>('HIKCENTRAL_PASSWORD') ?? '',
      apiKey: this.configService.get<string>('HIKCENTRAL_API_KEY') ?? '',
      apiKeyHeader:
        this.configService.get<string>('HIKCENTRAL_API_KEY_HEADER') ?? 'X-Subject-Token',
      mockMode: toBool(this.configService.get('HIKCENTRAL_MOCK_MODE')),
      rejectUnauthorized:
        this.configService.get<string>('HIKCENTRAL_REJECT_UNAUTHORIZED') !== 'false',
      directionMapping: {
        entry: ['entry', 'in', 'enter', '1'],
        exit: ['exit', 'out', 'leave', '2'],
      },
    };
  }

  getConfig(): Omit<HikCentralConfig, 'password' | 'apiKey'> {
    const { password, apiKey, ...safe } = this.config;
    return safe;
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
      { name: 'Багдулат', iin: '800101300001', card: '1001' },
      { name: 'Ергиш Берик', iin: '820202300002', card: '1002' },
    ];
    const s = new Date(`${start}T00:00:00`);
    const e = new Date(`${end}T00:00:00`);
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      people.forEach((p, idx) => {
        const baseHour = 8 + idx;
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
    const photoBase64 = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
    return {
      data: {
        list: [
          {
            personId: '770707300007',
            cardNo: '1007',
            personName: 'Асхат Нурланов',
            department: 'Отдел продаж',
            photo: photoBase64,
          },
          {
            personId: '880808300008',
            cardNo: '1008',
            personName: 'Динара Смагулова',
            department: 'Бухгалтерия',
            photo: photoBase64,
          },
          {
            personId: '990909300009',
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

    const base = new URL(this.config.baseUrl);
    const url = new URL(this.config.apiPath + endpoint, base);
    Object.entries(query).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    const isHttps = url.protocol === 'https:';
    const agent = isHttps
      ? new https.Agent({ rejectUnauthorized: this.config.rejectUnauthorized })
      : new http.Agent();

    const options: http.RequestOptions = {
      hostname: url.hostname,
      port: url.port || (isHttps ? '443' : '80'),
      path: url.pathname + url.search,
      method: 'GET',
      agent,
      headers: {},
    };

    if (this.config.authType === 'basic' && this.config.username) {
      options.headers = {
        Authorization:
          'Basic ' +
          Buffer.from(this.config.username + ':' + this.config.password).toString('base64'),
      };
    } else if (this.config.authType === 'apikey' && this.config.apiKey) {
      options.headers = { [this.config.apiKeyHeader]: this.config.apiKey };
    }

    return new Promise((resolve, reject) => {
      const client = isHttps ? https : http;
      const req = client.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            resolve(parsed);
          } catch {
            resolve({ raw: data });
          }
        });
      });
      req.on('error', reject);
      req.setTimeout(30000, () => reject(new Error('HikCentral request timeout')));
      req.end();
    });
  }

  private normalizePerson(p: Record<string, unknown>): HikCentralPerson {
    return {
      personId: String(p.personId ?? p.employeeNo ?? p.certNo ?? ''),
      cardNo: String(p.cardNo ?? p.cardNumber ?? ''),
      personName: String(p.personName ?? p.employeeName ?? p.name ?? ''),
      department: String(p.department ?? p.deptName ?? p.orgName ?? ''),
      photo: String(p.photo ?? p.photoBase64 ?? p.photoUrl ?? ''),
    };
  }

  private normalizeEvent(ev: Record<string, unknown>): HikCentralEvent | null {
    const dateTime =
      String(ev.eventTime ?? ev.time ?? ev.recordTime ?? ev.dateTime ?? ev.operateTime ?? '');
    const dt = new Date(dateTime);
    if (isNaN(dt.getTime())) {
      return null;
    }
    const dateStr = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const timeStr = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    const direction = String(ev.inOut ?? ev.doorInOutState ?? ev.direction ?? ev.eventType ?? '');
    return {
      personName: String(ev.personName ?? ev.employeeName ?? ev.name ?? ''),
      personId: String(ev.employeeNo ?? ev.personId ?? ev.certNo ?? ''),
      cardNo: String(ev.cardNo ?? ev.cardNumber ?? ''),
      date: dateStr,
      time: timeStr,
      direction: direction.toLowerCase(),
      deviceName: String(ev.deviceName ?? ev.doorName ?? ev.pointName ?? ''),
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
    this.assertEnabled();
    const query: Record<string, string> = {};
    if (startDate) query.startDate = startDate;
    if (endDate) query.endDate = endDate;

    const response = (await this.requestHikCentral('/eventRecord/events', query)) as Record<
      string,
      unknown
    >;

    let list: unknown[] = [];
    if (Array.isArray(response)) {
      list = response;
    } else if (response && Array.isArray(response.data)) {
      list = response.data as unknown[];
    } else if (response && response.data && Array.isArray((response.data as Record<string, unknown>).list)) {
      list = (response.data as Record<string, unknown>).list as unknown[];
    } else if (response && Array.isArray(response.list)) {
      list = response.list as unknown[];
    }

    const events = list
      .map((item) => this.normalizeEvent(item as Record<string, unknown>))
      .filter((e): e is HikCentralEvent => e !== null);

    return { events, count: events.length };
  }

  async fetchPersons(): Promise<{ persons: HikCentralPerson[]; count: number }> {
    this.assertEnabled();
    const response = (await this.requestHikCentral('/person/findList', {
      pageNo: '1',
      pageSize: '1000',
    })) as Record<string, unknown>;

    let list: unknown[] = [];
    if (response && Array.isArray(response.data)) {
      list = response.data as unknown[];
    } else if (response && response.data && Array.isArray((response.data as Record<string, unknown>).list)) {
      list = (response.data as Record<string, unknown>).list as unknown[];
    } else if (response && Array.isArray(response.list)) {
      list = response.list as unknown[];
    }

    const persons = list
      .map((item) => this.normalizePerson(item as Record<string, unknown>))
      .filter((p) => p.personName || p.personId);

    return { persons, count: persons.length };
  }

  async aggregateTimesheet(
    startDate?: string,
    endDate?: string,
  ): Promise<{ records: TimesheetRecord[]; eventCount: number }> {
    this.assertEnabled();
    const { events, count } = await this.fetchEvents(startDate, endDate);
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
            breaks.push({ start: cur.time, end: next.time, reason: 'Обед/перерыв' });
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
}
