import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as http from 'http';
import * as https from 'https';
import { URL } from 'url';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { leaderDepartmentIds } from '../auth/data-scope';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

export interface BinLookupResult {
  name: string;
  bin: string;
  city?: string;
  source: 'external' | 'mock' | 'database';
}

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async findAll(user?: RequestUser) {
    if (user?.role === 'BRANCH_DIRECTOR' && user.managedOrganizationId)
      return this.prisma.organization.findMany({
        where: { id: user.managedOrganizationId },
      });
    const ids = await leaderDepartmentIds(user, this.prisma);
    return this.prisma.organization.findMany({
      where:
        ids === null ? {} : { departments: { some: { id: { in: [...ids] } } } },
    });
  }

  async findOne(id: string, user?: RequestUser) {
    const managedOrganizationId =
      user?.role === 'BRANCH_DIRECTOR' ? user.managedOrganizationId : null;
    if (managedOrganizationId && managedOrganizationId !== id)
      throw new NotFoundException(`Organization with id ${id} not found`);
    const ids = managedOrganizationId
      ? null
      : await leaderDepartmentIds(user, this.prisma);
    const organization = await this.prisma.organization.findUnique({
      where: {
        id,
        ...(ids === null
          ? {}
          : { departments: { some: { id: { in: [...ids] } } } }),
      },
    });
    if (!organization) {
      throw new NotFoundException(`Organization with id ${id} not found`);
    }
    return organization;
  }

  create(dto: CreateOrganizationDto) {
    return this.prisma.organization.create({ data: dto });
  }

  async update(id: string, dto: UpdateOrganizationDto) {
    await this.findOne(id);
    return this.prisma.organization.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.organization.delete({ where: { id } });
  }

  async lookupBin(bin?: string): Promise<BinLookupResult | null> {
    if (!bin || !/^\d{12}$/.test(bin)) {
      throw new BadRequestException('Укажите корректный БИН из 12 цифр');
    }

    // 1. Проверяем собственную базу
    const existing = await this.prisma.organization.findFirst({
      where: { bin },
    });
    if (existing) {
      return {
        name: existing.name,
        bin: existing.bin || bin,
        city: existing.city || undefined,
        source: 'database',
      };
    }

    // 2. Пробуем внешний API, если настроен
    const externalUrl = this.configService.get<string>('BIN_LOOKUP_API_URL');
    if (externalUrl) {
      try {
        const external = await this.requestExternalBin(externalUrl, bin);
        if (external?.name && external?.bin) {
          return {
            name: external.name,
            bin: external.bin,
            city: external.city,
            source: 'external',
          };
        }
      } catch {
        // идём к fallback
      }
    }

    // 3. Fallback: mock-данные для известных БИН
    const mock = this.getMockBinData(bin);
    return mock?.name
      ? {
          name: mock.name,
          bin: mock.bin || bin,
          city: mock.city,
          source: 'mock',
        }
      : null;
  }

  private async requestExternalBin(
    urlTemplate: string,
    bin: string,
  ): Promise<Partial<BinLookupResult> | null> {
    const url = new URL(urlTemplate.replace('{{bin}}', bin));
    const isHttps = url.protocol === 'https:';
    const agent = isHttps
      ? new https.Agent({ rejectUnauthorized: false })
      : new http.Agent();

    return new Promise((resolve, reject) => {
      const client = isHttps ? https : http;
      const req = client.request(
        {
          hostname: url.hostname,
          port: url.port || (isHttps ? 443 : 80),
          path: url.pathname + url.search,
          method: 'GET',
          agent,
          timeout: 10000,
          signal: AbortSignal.timeout(10000),
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            try {
              const parsed: unknown = JSON.parse(data);
              resolve(this.normalizeExternalBinResponse(parsed));
            } catch {
              reject(new Error('Invalid external response'));
            }
          });
        },
      );
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('External BIN lookup timeout'));
      });
      req.end();
    });
  }

  private normalizeExternalBinResponse(
    data: unknown,
  ): Partial<BinLookupResult> | null {
    if (!data || typeof data !== 'object') return null;
    const record = data as Record<string, unknown>;
    const name = this.extractString(record, [
      'name',
      'companyName',
      'orgName',
      'fullName',
      'shortName',
    ]);
    const bin = this.extractString(record, ['bin', 'BIN', 'iinBin']);
    const city = this.extractString(record, ['city', 'region', 'address']);
    if (!name || !bin) return null;
    return { name, bin, city: city || undefined };
  }

  private extractString(
    data: Record<string, unknown>,
    keys: string[],
  ): string | null {
    for (const key of keys) {
      const value = data[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  }

  private getMockBinData(bin: string): Partial<BinLookupResult> | null {
    const mocks: Record<string, Partial<BinLookupResult>> = {
      '940440001930': { name: 'ТОО Азия', city: 'Алматы' },
      '940440001931': { name: 'АО Казахтелеком', city: 'Алматы' },
      '940440001932': { name: 'ТОО Kaspi Pay', city: 'Алматы' },
    };
    return mocks[bin] || null;
  }
}
