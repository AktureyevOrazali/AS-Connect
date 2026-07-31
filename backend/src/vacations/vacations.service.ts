import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVacationDto, UpdateVacationDto } from './dto/create-vacation.dto';

const VACATION_INCLUDE = {
  person: true,
  branch: true,
} satisfies Prisma.VacationInclude;

type VacationWithRelations = Prisma.VacationGetPayload<{
  include: typeof VACATION_INCLUDE;
}>;

@Injectable()
export class VacationsService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return VACATION_INCLUDE;
  }

  findAll(filters?: { branchId?: string; status?: string }): Promise<VacationWithRelations[]> {
    const where: Prisma.VacationWhereInput = {};
    if (filters?.branchId) {
      where.branchId = filters.branchId;
    }
    if (filters?.status) {
      where.status = filters.status;
    }
    return this.prisma.vacation.findMany({
      where,
      include: this.include(),
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<VacationWithRelations> {
    const vacation = await this.prisma.vacation.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!vacation) {
      throw new NotFoundException(`Vacation with id ${id} not found`);
    }
    return vacation;
  }

  create(data: CreateVacationDto): Promise<VacationWithRelations> {
    return this.prisma.vacation.create({
      data,
      include: this.include(),
    });
  }

  async update(id: string, data: UpdateVacationDto): Promise<VacationWithRelations> {
    await this.findOne(id);
    return this.prisma.vacation.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.vacation.delete({ where: { id } });
  }
}
