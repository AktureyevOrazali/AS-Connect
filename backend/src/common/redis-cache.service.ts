import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import { randomUUID } from 'crypto';

@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  private client?: ReturnType<typeof createClient>;
  private readonly logger = new Logger(RedisCacheService.name);
  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const url = this.config.get<string>('REDIS_URL');
    if (!url) return;
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      commandsQueueMaxLength: 32,
      socket: { connectTimeout: 1000, reconnectStrategy: false },
    });
    this.client.on('error', () =>
      this.logger.warn('Redis unavailable; reading from database'),
    );
    try {
      await this.client.connect();
    } catch {
      /* Optional cache must not block startup. */
    }
  }

  private connection() {
    return this.client?.isReady
      ? this.client.withAbortSignal(AbortSignal.timeout(1000))
      : undefined;
  }

  async remember<T>(resource: string, load: () => Promise<T>): Promise<T> {
    const client = this.connection();
    if (!client) return load();
    let key: string;
    try {
      const version = await client.get(`as-connect:${resource}:version`);
      key = `as-connect:${resource}:${version || 'initial'}`;
      const cached = await client.get(key);
      if (cached) return JSON.parse(cached) as T;
    } catch {
      return load();
    }
    const result = await load();
    try {
      await this.connection()?.set(key, JSON.stringify(result), { EX: 60 });
    } catch {
      /* Cache miss is safe. */
    }
    return result;
  }

  async invalidate(resource: string) {
    try {
      await this.connection()?.set(
        `as-connect:${resource}:version`,
        randomUUID(),
      );
    } catch {
      /* TTL bounds stale data if Redis fails during a write. */
    }
  }

  onModuleDestroy() {
    if (this.client?.isOpen) this.client.destroy();
  }
}
