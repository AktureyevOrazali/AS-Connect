import { Injectable, NotFoundException } from '@nestjs/common';
import { GlobalTask } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGlobalTaskDto } from './dto/create-global-task.dto';
import { UpdateGlobalTaskDto } from './dto/update-global-task.dto';

@Injectable()
export class GlobalTasksService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<GlobalTask[]> {
    return this.prisma.globalTask.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<GlobalTask> {
    const task = await this.prisma.globalTask.findUnique({ where: { id } });
    if (!task) {
      throw new NotFoundException(`Global task with id ${id} not found`);
    }
    return task;
  }

  create(dto: CreateGlobalTaskDto): Promise<GlobalTask> {
    return this.prisma.globalTask.create({
      data: {
        ...dto,
        status: dto.status ?? 'В работе',
      },
    });
  }

  async update(id: string, dto: UpdateGlobalTaskDto): Promise<GlobalTask> {
    await this.findOne(id);
    return this.prisma.globalTask.update({ where: { id }, data: dto });
  }

  async remove(id: string): Promise<GlobalTask> {
    await this.findOne(id);
    return this.prisma.globalTask.delete({ where: { id } });
  }
}
