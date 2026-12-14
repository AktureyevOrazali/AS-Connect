import { Injectable, NotFoundException } from '@nestjs/common';
import { News } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateNewsDto } from './dto/create-news.dto';
import { UpdateNewsDto } from './dto/update-news.dto';

@Injectable()
export class NewsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<News[]> {
    return this.prisma.news.findMany({
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string): Promise<News> {
    const item = await this.prisma.news.findUnique({ where: { id } });
    if (!item) {
      throw new NotFoundException(`News item with id ${id} not found`);
    }
    return item;
  }

  create(dto: CreateNewsDto): Promise<News> {
    return this.prisma.news.create({
      data: { ...dto, date: new Date(dto.date) },
    });
  }

  async update(id: string, dto: UpdateNewsDto): Promise<News> {
    await this.findOne(id);
    return this.prisma.news.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<News> {
    await this.findOne(id);
    return this.prisma.news.delete({ where: { id } });
  }
}
