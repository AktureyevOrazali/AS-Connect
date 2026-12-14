import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { TimesheetImportService } from '../timesheet/timesheet-import.service';
import { IntegrationsService } from './integrations.service';

export interface CsvWatcherConfig {
  enabled: boolean;
  watchPath: string;
  intervalMs: number;
  processedSubdir: string;
  peopleFilenamePattern?: string;
  timesheetFilenamePattern?: string;
}

const DEFAULT_CONFIG: CsvWatcherConfig = {
  enabled: false,
  watchPath: '',
  intervalMs: 60000,
  processedSubdir: 'processed',
};

@Injectable()
export class CsvWatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CsvWatcherService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private scanning = false;

  constructor(
    private readonly integrationsService: IntegrationsService,
    private readonly timesheetImportService: TimesheetImportService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.startIfEnabled();
  }

  async restart(): Promise<void> {
    this.stop();
    await this.startIfEnabled();
  }

  onModuleDestroy(): void {
    this.stop();
  }

  private async startIfEnabled(): Promise<void> {
    const config = await this.getConfig();
    if (!config.enabled || !config.watchPath) {
      this.logger.log('CSV watcher is disabled or path not set');
      return;
    }
    this.start(config);
  }

  private async getConfig(): Promise<CsvWatcherConfig> {
    const stored = await this.integrationsService.findByType('HIKCENTRAL');
    const base = this.integrationsService.getHikCentralConfig(stored);
    const csvConfig = (base.config.csvWatcher ||
      {}) as Partial<CsvWatcherConfig>;
    const config = { ...DEFAULT_CONFIG, ...csvConfig };
    if (!Number.isFinite(config.intervalMs) || config.intervalMs < 1000) {
      throw new Error('CSV watcher intervalMs must be at least 1000');
    }
    if (
      !config.processedSubdir ||
      ['.', '..'].includes(config.processedSubdir) ||
      /[\\/]/.test(config.processedSubdir)
    ) {
      throw new Error(
        'CSV watcher processedSubdir must be a single directory name',
      );
    }
    return config;
  }

  private resolveWatchPath(rawPath: string): string {
    // Use path.resolve to normalize separators and handle relative paths.
    // On Windows, path.resolve accepts forward slashes too.
    return path.resolve(rawPath.trim());
  }

  private start(config: CsvWatcherConfig): void {
    if (this.running) return;
    this.running = true;
    const resolved = this.resolveWatchPath(config.watchPath);
    this.logger.log(
      `Starting CSV watcher on ${resolved} every ${config.intervalMs}ms`,
    );

    const tick = async () => {
      try {
        await this.scan(config);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(`CSV watcher scan failed: ${message}`);
      }
    };

    void tick();
    this.timer = setInterval(() => void tick(), config.intervalMs);
  }

  async scanNow(): Promise<{
    scanned: number;
    processed: number;
    errors: number;
    message: string;
  }> {
    const config = await this.getConfig();
    if (!config.enabled || !config.watchPath) {
      return {
        scanned: 0,
        processed: 0,
        errors: 0,
        message: 'CSV watcher is disabled or path not set',
      };
    }
    let processed = 0;
    let errors = 0;
    try {
      const files = await this.scan(config);
      processed = files.processed;
      errors = files.errors;
      return {
        scanned: files.scanned,
        processed,
        errors,
        message: `Scanned ${files.scanned} CSV file(s), processed ${processed}, errors ${errors}`,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return { scanned: 0, processed: 0, errors: 1, message };
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    this.logger.log('CSV watcher stopped');
  }

  private async scan(
    config: CsvWatcherConfig,
  ): Promise<{ scanned: number; processed: number; errors: number }> {
    if (this.scanning) return { scanned: 0, processed: 0, errors: 0 };
    this.scanning = true;
    try {
      return await this.scanFiles(config);
    } finally {
      this.scanning = false;
    }
  }

  private async scanFiles(
    config: CsvWatcherConfig,
  ): Promise<{ scanned: number; processed: number; errors: number }> {
    const watchPath = this.resolveWatchPath(config.watchPath);
    this.logger.debug(`Scanning watch path: ${watchPath}`);

    if (!(await fs.promises.stat(watchPath).catch(() => null))?.isDirectory()) {
      this.logger.warn(`Watch path does not exist: ${watchPath}`);
      return { scanned: 0, processed: 0, errors: 0 };
    }

    const entries = await fs.promises.readdir(watchPath, {
      withFileTypes: true,
    });
    const files = entries
      .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.csv'))
      .map((e) => e.name);

    if (files.length === 0) {
      return { scanned: 0, processed: 0, errors: 0 };
    }

    this.logger.log(
      `Found ${files.length} CSV file(s) to process in ${watchPath}`,
    );

    const processedDir = path.join(watchPath, config.processedSubdir);
    await fs.promises.mkdir(processedDir, { recursive: true });

    let processed = 0;
    let errors = 0;

    for (const file of files) {
      const filePath = path.join(watchPath, file);
      try {
        const content = await fs.promises.readFile(filePath, 'utf-8');
        if (!this.isTimesheetCsv(content, file, config)) continue;
        const result = await this.timesheetImportService.importFromCsv(content);
        this.logger.log(
          `Imported timesheet from ${file}: created=${result.created}, updated=${result.updated}, errors=${result.errors.length}`,
        );

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const processedName = `${timestamp}_${file}`;
        await fs.promises.rename(
          filePath,
          path.join(processedDir, processedName),
        );
        processed++;
      } catch (err: unknown) {
        errors++;
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(`Failed to process ${file}: ${message}`);
      }
    }

    return { scanned: files.length, processed, errors };
  }

  private isTimesheetCsv(
    content: string,
    filename: string,
    config: CsvWatcherConfig,
  ): boolean {
    const lowerName = filename.toLowerCase();
    if (
      config.peopleFilenamePattern &&
      lowerName.includes(config.peopleFilenamePattern.toLowerCase())
    ) {
      return false;
    }
    if (
      config.timesheetFilenamePattern &&
      lowerName.includes(config.timesheetFilenamePattern.toLowerCase())
    ) {
      return true;
    }

    const firstLine = content.split(/\r?\n/).find((l) => l.trim()) || '';
    const lower = firstLine.toLowerCase();

    const hasName =
      lower.includes('фио') ||
      lower.includes('name') ||
      lower.includes('сотрудник');
    const hasDate = lower.includes('дата') || lower.includes('date');
    const hasArrival =
      lower.includes('приход') ||
      lower.includes('arrival') ||
      lower.includes('вход');

    if (hasName && hasDate && hasArrival) return true;
    if (hasName && !hasDate) return false;

    // Fallback by filename keywords
    if (
      lowerName.includes('people') ||
      lowerName.includes('person') ||
      lowerName.includes('сотрудник') ||
      lowerName.includes('физ')
    ) {
      return false;
    }
    if (
      lowerName.includes('time') ||
      lowerName.includes('attendance') ||
      lowerName.includes('табель') ||
      lowerName.includes('посещ')
    ) {
      return true;
    }

    return false;
  }
}
