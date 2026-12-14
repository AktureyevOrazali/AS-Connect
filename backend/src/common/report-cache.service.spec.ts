import { ReportCacheService, reportKey } from './report-cache.service';
import type { PrismaService } from '../prisma/prisma.service';

function fixture() {
  let version = 1n;
  const db = { $queryRaw: jest.fn(() => Promise.resolve([{ version }])) };
  return {
    cache: new ReportCacheService(db as unknown as PrismaService),
    db,
    change: () => version++,
  };
}

describe('report calculations', () => {
  it('shares one in-flight calculation between concurrent requests', async () => {
    const { cache } = fixture();
    let finish!: (value: number) => void;
    const load = jest.fn(
      () =>
        new Promise<number>((resolve) => {
          finish = resolve;
        }),
    );
    const requests = Array.from({ length: 100 }, () =>
      cache.remember('company', load),
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(load).toHaveBeenCalledTimes(1);
    finish(42);
    expect(await Promise.all(requests)).toEqual(Array(100).fill(42));
  });

  it('does not reuse results after a committed source version change', async () => {
    const { cache, change, db } = fixture();
    expect(await cache.remember('scope', () => Promise.resolve('old'))).toBe(
      'old',
    );
    change();
    expect(await cache.remember('scope', () => Promise.resolve('new'))).toBe(
      'new',
    );
    expect(db.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it('does not let a stale in-flight completion replace a newer revision', async () => {
    const { cache, change } = fixture();
    let finish!: (value: string) => void;
    const stale = cache.remember(
      'scope',
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        }),
    );
    await new Promise((resolve) => setImmediate(resolve));
    change();
    expect(await cache.remember('scope', () => Promise.resolve('new'))).toBe(
      'new',
    );
    finish('old');
    await stale;
    expect(await cache.remember('scope', () => Promise.resolve('wrong'))).toBe(
      'new',
    );
  });

  it('separates company, empty, department, person and period scopes', async () => {
    const { cache } = fixture();
    const filters = { year: 2026, month: 9 };
    const keys = [
      reportKey('attendance', filters, null),
      reportKey('attendance', filters, []),
      reportKey('attendance', filters, ['a']),
      reportKey('attendance', filters, ['b']),
      reportKey('attendance', { ...filters, personId: 'p' }, null),
      reportKey('attendance', { ...filters, month: 10 }, null),
      reportKey('attendance', { ...filters, organizationId: 'o' }, null),
      reportKey('reviews:true', filters, null),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    for (const [index, key] of keys.entries())
      expect(await cache.remember(key, () => Promise.resolve(index))).toBe(
        index,
      );
    expect(reportKey('attendance', filters, ['a', 'b'])).toBe(
      reportKey('attendance', filters, ['b', 'a']),
    );
  });

  it('retries failed calculations and never returns a cache entry when revision reads fail', async () => {
    const { cache, db } = fixture();
    await expect(
      cache.remember('scope', () => Promise.reject(new Error('failed'))),
    ).rejects.toThrow('failed');
    expect(await cache.remember('scope', () => Promise.resolve(1))).toBe(1);
    db.$queryRaw.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(
      cache.remember('scope', () => Promise.resolve(2)),
    ).rejects.toThrow('database unavailable');
  });

  it('refreshes clock-sensitive results after ten seconds', async () => {
    const { cache } = fixture();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(1000);
    try {
      await cache.remember('scope', () => Promise.resolve(1));
      clock.mockReturnValue(11001);
      expect(await cache.remember('scope', () => Promise.resolve(2))).toBe(2);
    } finally {
      clock.mockRestore();
    }
  });

  it('bounds retained calculations and evicts the least recently used scope', async () => {
    const { cache } = fixture();
    for (let i = 0; i < 16; i++)
      await cache.remember(String(i), () => Promise.resolve(i));
    await cache.remember('0', () => Promise.resolve(-1));
    await cache.remember('16', () => Promise.resolve(16));
    expect(await cache.remember('0', () => Promise.resolve(-1))).toBe(0);
    expect(await cache.remember('1', () => Promise.resolve(99))).toBe(99);
  });
});
