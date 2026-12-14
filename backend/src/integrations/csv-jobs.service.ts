import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import { CsvWatcherService } from './csv-watcher.service';

const QUEUE = 'csv-scan';
@Injectable()
export class CsvJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly boss: PgBoss;
  private readonly logger = new Logger(CsvJobsService.name);
  constructor(
    config: ConfigService,
    private readonly watcher: CsvWatcherService,
  ) {
    this.boss = new PgBoss({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      max: 2,
    });
    this.boss.on('error', () =>
      this.logger.error('CSV background queue error'),
    );
  }
  async onModuleInit() {
    await this.boss.start();
    await this.boss.createQueue(QUEUE, {
      policy: 'exclusive',
      retryLimit: 0,
      expireInSeconds: 1800,
      retentionSeconds: 86400,
    });
    await this.boss.work(QUEUE, { pollingIntervalSeconds: 1 }, async () => {
      const result = await this.watcher.scanNow();
      if (result.errors) throw new Error(result.message);
      return result;
    });
  }
  async enqueue(type: string) {
    if (type.toUpperCase() !== 'HIKCENTRAL')
      throw new BadRequestException('Only HIKCENTRAL supports CSV scan');
    const jobId = await this.boss.send(QUEUE, {}, { retryLimit: 0 });
    return {
      jobId,
      message: jobId
        ? 'Сканирование поставлено в очередь'
        : 'Сканирование уже выполняется',
    };
  }
  async status(id: string) {
    const job = await this.boss.getJobById(QUEUE, id);
    if (!job) throw new NotFoundException('Задача не найдена');
    return {
      id: job.id,
      state: job.state,
      result: job.state === 'completed' ? job.output : null,
      message:
        job.state === 'failed'
          ? 'Не удалось выполнить сканирование. Проверьте настройки и журналы сервера.'
          : undefined,
    };
  }
  async onModuleDestroy() {
    await this.boss.stop({ graceful: true, timeout: 10000 });
  }
}
