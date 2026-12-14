import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCatalogItemDto } from './dto/create-catalog-item.dto';
import { UpdateCatalogItemDto } from './dto/update-catalog-item.dto';
import { RedisCacheService } from '../common/redis-cache.service';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: RedisCacheService,
  ) {}

  findAll() {
    return this.cache.remember('catalog', () =>
      this.prisma.catalogItem.findMany(),
    );
  }

  async findOne(id: string) {
    const item = await this.prisma.catalogItem.findUnique({
      where: { id },
    });
    if (!item) {
      throw new NotFoundException(`Catalog item with id ${id} not found`);
    }
    return item;
  }

  async create(dto: CreateCatalogItemDto) {
    const item = await this.prisma.catalogItem.create({
      data: {
        ...dto,
        limit: dto.limit ?? 0,
      },
    });
    await this.cache.invalidate('catalog');
    return item;
  }

  async update(id: string, dto: UpdateCatalogItemDto) {
    await this.findOne(id);
    const item = await this.prisma.catalogItem.update({
      where: { id },
      data: dto,
    });
    await this.cache.invalidate('catalog');
    return item;
  }

  async remove(id: string) {
    await this.findOne(id);
    const item = await this.prisma.catalogItem.delete({ where: { id } });
    await this.cache.invalidate('catalog');
    return item;
  }
}
