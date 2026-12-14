import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

interface Entry {
  version: bigint;
  expiresAt: number;
  value: Promise<unknown>;
}

/** Bounded, per-process calculations; PostgreSQL controls cross-process freshness. */
@Injectable()
export class ReportCacheService {
  private readonly entries = new Map<string, Entry>();
  private version?: bigint;
  constructor(private readonly db: PrismaService) {}

  async remember<T>(key: string, load: () => Promise<T>): Promise<T> {
    // Never memoize this read: a request after a committed edit must see its version.
    const [revision] = await this.db.$queryRaw<{ version: bigint }[]>`
      SELECT "version" FROM "ReportRevision" WHERE "id" = 1
    `;
    if (!revision) throw new Error('Report revision is not initialized');
    if (this.version !== revision.version) {
      this.entries.clear();
      this.version = revision.version;
    }
    const now = Date.now();
    const cached = this.entries.get(key);
    if (
      cached &&
      cached.version === revision.version &&
      cached.expiresAt > now
    ) {
      this.entries.delete(key);
      this.entries.set(key, cached);
      return cached.value as Promise<T>;
    }
    // Expiry also refreshes calculations which depend on the current wall clock.
    // In-flight entries share one calculation even if it takes longer than the TTL.
    const entry: Entry = {
      version: revision.version,
      expiresAt: Infinity,
      value: Promise.resolve(),
    };
    this.entries.delete(key);
    while (this.entries.size >= 16) {
      for (const oldest of this.entries.keys()) {
        this.entries.delete(oldest);
        break;
      }
    }
    this.entries.set(key, entry);
    entry.value = Promise.resolve()
      .then(load)
      .then(
        (value) => {
          entry.expiresAt = Date.now() + 10_000;
          return value;
        },
        (error: unknown) => {
          if (this.entries.get(key) === entry) this.entries.delete(key);
          throw error;
        },
      );
    return entry.value as Promise<T>;
  }
}

export interface ReportFilters {
  year: number;
  month: number;
  organizationId?: string;
  departmentId?: string;
  departmentIds?: readonly string[];
  personId?: string;
}

/** Only equivalent, already-resolved access scopes may share a calculation. */
export function reportKey(
  kind: string,
  filters: ReportFilters,
  scopeIds: readonly string[] | null,
) {
  const departments = scopeIds ?? filters.departmentIds;
  return JSON.stringify([
    kind,
    filters.year,
    filters.month,
    filters.organizationId ?? null,
    filters.departmentId ?? null,
    departments ? [...departments].sort() : null,
    filters.personId ?? null,
  ]);
}
