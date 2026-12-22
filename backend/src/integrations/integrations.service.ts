import { Injectable } from '@nestjs/common';
import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { UpsertIntegrationDto } from './dto/upsert-integration.dto';
import type { IntegrationSettings, Prisma } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import {
  BumblebeeAuthenticationError,
  BumblebeeLoginClient,
} from './bumblebee-login.client';

export interface CsvWatcherConfig {
  enabled?: boolean;
  watchPath?: string;
  intervalMs?: number;
  processedSubdir?: string;
  peopleFilenamePattern?: string;
  timesheetFilenamePattern?: string;
}

export interface PgSyncConfig {
  enabled?: boolean;
  tableName?: string;
  schema?: string;
  useSameDb?: boolean;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  mapping?: Record<string, string>;
}

export interface HikCentralConfig {
  authenticationFailure?: { code?: number; message: string; checkedAt: string };
  attendanceDirectionMode?: 'explicit' | 'alternating';
  syncMode?: 'openapi' | 'pgsql' | 'bumblebee';
  baseUrl?: string;
  apiPath?: string;
  authType?: 'basic' | 'apikey' | 'none';
  username?: string;
  password?: string;
  apiKey?: string;
  apiKeyHeader?: string;
  rejectUnauthorized?: boolean;
  directionEntry?: string[];
  directionExit?: string[];
  autoSyncIntervalMin?: number;
  morningFixHour?: number;
  csvWatcher?: CsvWatcherConfig;
  pgSync?: PgSyncConfig;
}

export interface IntegrationStatus {
  type: string;
  enabled: boolean;
  mockMode: boolean;
  reachable: boolean;
  message: string;
}

const DEFAULT_HIKCENTRAL_CONFIG: HikCentralConfig = {
  syncMode: 'openapi',
  baseUrl: 'https://192.168.15.240',
  apiPath: '/artemis/api/acs/v1',
  authType: 'basic',
  username: 'admin',
  password: '',
  apiKey: '',
  apiKeyHeader: 'X-Subject-Token',
  rejectUnauthorized: false,
  directionEntry: ['entry', 'in', 'enter', '1', 'вход'],
  directionExit: ['exit', 'out', 'leave', '2', 'выход'],
  autoSyncIntervalMin: 10,
  morningFixHour: 9,
  csvWatcher: {
    enabled: false,
    watchPath: '',
    intervalMs: 60000,
    processedSubdir: 'processed',
  },
  pgSync: {
    enabled: false,
    tableName: 'skud_events',
    schema: 'public',
    useSameDb: true,
    host: 'localhost',
    port: 5432,
    database: '',
    username: '',
    password: '',
    mapping: {
      employeeId: 'employeeId',
      eventTime: 'eventTime',
      eventDate: 'eventDate',
      eventTimeOnly: 'eventTimeOnly',
      authResult: 'authResult',
      authType: 'authType',
      deviceName: 'deviceName',
      deviceSerial: 'deviceSerial',
      resourceName: 'resourceName',
      readerName: 'readerName',
      firstName: 'firstName',
      lastName: 'lastName',
      personName: 'personName',
      peopleGroup: 'peopleGroup',
      department: 'peopleGroup',
      cardNo: 'cardNo',
      direction: 'direction',
      directionIn: 'directionIn',
      directionOut: 'directionOut',
      temperature: 'temperature',
      temperatureStatus: 'temperatureStatus',
      maskStatus: 'maskStatus',
      workStatus: 'workStatus',
    },
  },
};

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bumblebee: BumblebeeLoginClient,
  ) {}

  async findAll(): Promise<IntegrationSettings[]> {
    return this.prisma.integrationSettings.findMany({
      orderBy: { type: 'asc' },
    });
  }

  async findByType(type: string): Promise<IntegrationSettings | null> {
    return this.prisma.integrationSettings.findUnique({ where: { type } });
  }

  async upsert(
    type: string,
    dto: UpsertIntegrationDto,
  ): Promise<IntegrationSettings> {
    const config = { ...(dto.config ?? {}) };
    if (type === 'HIKCENTRAL') {
      const stored = await this.findByType(type);
      const previous = (stored?.config ?? {}) as HikCentralConfig;
      delete config.authenticationFailure;
      if (
        previous.authenticationFailure &&
        this.sameCredentials(previous, config)
      ) {
        config.authenticationFailure = previous.authenticationFailure;
      }
    }
    const data: Prisma.IntegrationSettingsCreateInput = {
      type,
      enabled: dto.enabled ?? false,
      mockMode: dto.mockMode ?? true,
      config: config as Prisma.InputJsonValue,
    };
    return this.prisma.integrationSettings.upsert({
      where: { type },
      update: {
        enabled: data.enabled,
        mockMode: data.mockMode,
        config: data.config,
      },
      create: data,
    });
  }

  private sameCredentials(a: HikCentralConfig, b: HikCentralConfig): boolean {
    return (
      a.baseUrl === b.baseUrl &&
      a.username === b.username &&
      a.password === b.password
    );
  }

  async openHikCentralSession(config: HikCentralConfig) {
    if (config.authenticationFailure) {
      throw new BadRequestException(config.authenticationFailure.message);
    }
    try {
      return await this.bumblebee.login(config);
    } catch (error) {
      if (
        error instanceof BumblebeeAuthenticationError &&
        (error.serverCode === 210 || error.remainingAttempts !== undefined)
      ) {
        const stored = await this.findByType('HIKCENTRAL');
        const previous = (stored?.config ?? {}) as HikCentralConfig;
        if (stored && this.sameCredentials(previous, config)) {
          await this.prisma.integrationSettings.updateMany({
            where: { id: stored.id, updatedAt: stored.updatedAt },
            data: {
              config: {
                ...(stored.config as Prisma.JsonObject),
                authenticationFailure: {
                  code: error.serverCode ?? null,
                  message: error.message,
                  checkedAt: new Date().toISOString(),
                },
              },
            },
          });
        }
      }
      throw error;
    }
  }

  getHikCentralConfig(stored: IntegrationSettings | null): {
    enabled: boolean;
    mockMode: boolean;
    config: HikCentralConfig;
  } {
    if (process.env.AZIA_TRAINING_STAND === 'true') {
      return {
        enabled: false,
        mockMode: true,
        config: DEFAULT_HIKCENTRAL_CONFIG,
      };
    }
    const config = (stored?.config as HikCentralConfig) ?? {};
    return {
      enabled: stored?.enabled ?? false,
      mockMode: stored?.mockMode ?? true,
      config: { ...DEFAULT_HIKCENTRAL_CONFIG, ...config },
    };
  }

  private hasCsvFallback(config: HikCentralConfig): boolean {
    const cw = config.csvWatcher;
    if (!cw?.enabled || !cw.watchPath) {
      return false;
    }
    try {
      return fs.existsSync(path.resolve(cw.watchPath.trim()));
    } catch {
      return false;
    }
  }

  async testConnection(
    type: string,
    override?: {
      enabled?: boolean;
      mockMode?: boolean;
      config?: Record<string, unknown>;
    },
  ): Promise<IntegrationStatus> {
    if (process.env.AZIA_TRAINING_STAND === 'true') {
      return {
        type,
        enabled: false,
        mockMode: true,
        reachable: false,
        message: 'Интеграции отключены на учебном стенде.',
      };
    }
    if (type !== 'HIKCENTRAL') {
      return {
        type,
        enabled: false,
        mockMode: false,
        reachable: false,
        message: 'Неизвестный тип интеграции',
      };
    }

    const stored = await this.findByType(type);
    const base = this.getHikCentralConfig(stored);
    const enabled = override?.enabled ?? base.enabled;
    const mockMode = override?.mockMode ?? base.mockMode;
    const config = override?.config
      ? {
          ...base.config,
          ...(override.config as HikCentralConfig),
        }
      : base.config;
    if (!this.sameCredentials(base.config, config))
      delete config.authenticationFailure;

    if (!enabled) {
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: 'Интеграция отключена',
      };
    }

    if (mockMode) {
      return {
        type,
        enabled,
        mockMode,
        reachable: true,
        message: 'Демо-режим: подключение имитируется',
      };
    }

    const syncMode = config.syncMode || 'openapi';

    if (syncMode === 'pgsql') {
      return this.testPgSync(config, enabled, mockMode, type);
    }

    if (syncMode === 'bumblebee') {
      try {
        const session = await this.openHikCentralSession(config);
        await session.browser.close();
        return {
          type,
          enabled,
          mockMode,
          reachable: true,
          message: 'Вход в HikCentral выполнен успешно.',
        };
      } catch (error) {
        return {
          type,
          enabled,
          mockMode,
          reachable: false,
          message:
            error instanceof Error
              ? error.message
              : 'Не удалось войти в HikCentral.',
        };
      }
    }

    const csvFallback = this.hasCsvFallback(config);

    if (
      !config.baseUrl ||
      config.baseUrl === 'https://hikcentral.example.com'
    ) {
      if (csvFallback) {
        return {
          type,
          enabled,
          mockMode,
          reachable: true,
          message:
            'Адрес OpenAPI не указан, но автоимпорт CSV настроен и папка найдена',
        };
      }
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: 'Не указан адрес сервера СКУД',
      };
    }

    try {
      const apiUrl = `${config.baseUrl.replace(/\/$/, '')}${config.apiPath || '/artemis/api/acs/v1'}`;
      const result = await this.pingUrl(apiUrl, config.rejectUnauthorized);
      if (
        result.ok &&
        (result.status === 200 ||
          result.status === 401 ||
          result.status === 403)
      ) {
        return {
          type,
          enabled,
          mockMode,
          reachable: true,
          message: 'API СКУД доступно (авторизация требуется)',
        };
      }
      if (csvFallback) {
        return {
          type,
          enabled,
          mockMode,
          reachable: true,
          message: `API СКУД недоступно (HTTP ${result.status}), но автоимпорт CSV настроен и папка найдена`,
        };
      }
      if (result.status === 502 || result.status === 503) {
        return {
          type,
          enabled,
          mockMode,
          reachable: false,
          message: `API СКУД недоступно (HTTP ${result.status}). Возможно, модуль OpenAPI/Artemis отключён на сервере. Попробуйте режим синхронизации через PostgreSQL.`,
        };
      }
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: `API СКУД недоступно (HTTP ${result.status}). Проверьте адрес, логин/пароль и настройки сервера.`,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ошибка соединения';
      if (csvFallback) {
        return {
          type,
          enabled,
          mockMode,
          reachable: true,
          message: `API СКУД недоступно: ${message}. Автоимпорт CSV настроен и папка найдена`,
        };
      }
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: `Не удалось связаться с сервером СКУД: ${message}`,
      };
    }
  }

  private async testPgSync(
    config: HikCentralConfig,
    enabled: boolean,
    mockMode: boolean,
    type: string,
  ): Promise<IntegrationStatus> {
    const pgSync = config.pgSync || DEFAULT_HIKCENTRAL_CONFIG.pgSync;
    if (!pgSync?.enabled) {
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: 'Синхронизация через PostgreSQL не включена',
      };
    }
    if (!pgSync.tableName) {
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: 'Не указано имя таблицы PostgreSQL для синхронизации',
      };
    }
    if (!pgSync.useSameDb) {
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message:
          'В текущей версии поддерживается только синхронизация в ту же базу данных (useSameDb: true). Укажите в HikCentral в качестве целевой БД параметры подключения к БД портала.',
      };
    }
    try {
      if (
        pgSync.tableName !== 'skud_events' ||
        (pgSync.schema && pgSync.schema !== 'public')
      ) {
        throw new Error('Поддерживается таблица public.skud_events');
      }
      await this.prisma.$queryRaw`SELECT 1 FROM public.skud_events LIMIT 1`;
      return {
        type,
        enabled,
        mockMode,
        reachable: true,
        message: `Таблица "${pgSync.tableName}" найдена. PostgreSQL-синхронизация готова.`,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ошибка соединения';
      return {
        type,
        enabled,
        mockMode,
        reachable: false,
        message: `Не удалось прочитать таблицу "${pgSync.tableName}": ${message}. Убедитесь, что HikCentral уже создал таблицу или что имя таблицы указано верно.`,
      };
    }
  }

  private pingUrl(
    url: string,
    rejectUnauthorized = true,
  ): Promise<{ ok: boolean; status?: number }> {
    return new Promise((resolve, reject) => {
      const parsed = new URL(url);
      const client = parsed.protocol === 'https:' ? https : http;
      const options: https.RequestOptions = {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: parsed.pathname || '/',
        method: 'GET',
        timeout: 10000,
        signal: AbortSignal.timeout(10000),
        rejectUnauthorized,
      };
      const req = client.request(options, (res: http.IncomingMessage) => {
        res.resume();
        resolve({ ok: true, status: res.statusCode ?? undefined });
      });
      req.on('error', (err: Error) => reject(err));
      req.on('timeout', () => req.destroy(new Error('Таймаут соединения')));
      req.end();
    });
  }
}
