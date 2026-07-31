import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCatalogItemDto } from './dto/create-catalog-item.dto';
import { UpdateCatalogItemDto } from './dto/update-catalog-item.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.catalogItem.findMany();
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

  create(dto: CreateCatalogItemDto) {
    return this.prisma.catalogItem.create({
      data: {
        ...dto,
        limit: dto.limit ?? 0,
      },
    });
  }

  async update(id: string, dto: UpdateCatalogItemDto) {
    await this.findOne(id);
    return this.prisma.catalogItem.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.catalogItem.delete({ where: { id } });
  }
}
