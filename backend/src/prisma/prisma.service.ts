import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { Logger } from '@nestjs/common';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    super({
      log: [{ emit: 'event', level: 'query' }],
      omit: { person: { welcomeSeenAt: true, birthdaySeenOn: true } },
    });
    const logger = new Logger('SlowQuery');
    const threshold = Number(process.env.SLOW_QUERY_MS || 250);
    // Log duration only: SQL and parameters can contain employee data.
    this.$on('query' as never, (event: Prisma.QueryEvent) => {
      if (event.duration >= threshold)
        logger.warn({ durationMs: event.duration, target: event.target });
    });
  }
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
