import { ConfigService } from '@nestjs/config';
import { createClient } from 'redis';
import { RedisCacheService } from './redis-cache.service';

jest.mock('redis', () => ({ createClient: jest.fn() }));

describe('Optional Redis catalog cache', () => {
  const values = new Map<string, string>();
  const client = {
    isReady: true,
    isOpen: true,
    connect: jest.fn().mockResolvedValue(undefined),
    on: jest.fn(),
    destroy: jest.fn(),
    withAbortSignal: jest.fn(),
    get: jest.fn((key: string) => Promise.resolve(values.get(key) || null)),
    set: jest.fn((key: string, value: string) => {
      values.set(key, value);
      return Promise.resolve('OK');
    }),
  };
  beforeEach(() => {
    values.clear();
    jest.clearAllMocks();
    client.isReady = true;
    client.withAbortSignal.mockReturnValue(client);
    jest.mocked(createClient).mockReturnValue(client as never);
  });
  const service = (url = 'redis://localhost:6379') =>
    new RedisCacheService(new ConfigService({ REDIS_URL: url }));

  it('uses the database without Redis and does not connect', async () => {
    const cache = service('');
    await cache.onModuleInit();
    const load = jest.fn().mockResolvedValue(['fresh']);
    expect(await cache.remember('catalog', load)).toEqual(['fresh']);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('reuses cached data, expires entries and invalidates after a write', async () => {
    const cache = service();
    await cache.onModuleInit();
    const load = jest.fn().mockResolvedValue(['old']);
    await cache.remember('catalog', load);
    expect(await cache.remember('catalog', load)).toEqual(['old']);
    expect(load).toHaveBeenCalledTimes(1);
    expect(client.set).toHaveBeenCalledWith(
      'as-connect:catalog:initial',
      '["old"]',
      { EX: 60 },
    );
    await cache.invalidate('catalog');
    load.mockResolvedValue(['new']);
    expect(await cache.remember('catalog', load)).toEqual(['new']);
    expect(load).toHaveBeenCalledTimes(2);
    cache.onModuleDestroy();
    expect(client.destroy).toHaveBeenCalled();
  });

  it('falls back to the database when Redis fails', async () => {
    const cache = service();
    await cache.onModuleInit();
    client.get.mockRejectedValueOnce(new Error('offline'));
    const load = jest.fn().mockResolvedValue(['fresh']);
    expect(await cache.remember('catalog', load)).toEqual(['fresh']);
    client.isReady = false;
    expect(await cache.remember('catalog', load)).toEqual(['fresh']);
  });
});
