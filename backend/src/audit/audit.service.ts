import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditLog, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { CreateAuditLogDto } from './dto/create-audit-log.dto';

const AUDIT_INCLUDE = {
  user: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.AuditLogInclude;

type AuditLogWithUser = Prisma.AuditLogGetPayload<{
  include: typeof AUDIT_INCLUDE;
}>;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return AUDIT_INCLUDE;
  }

  findAll(filters: {
    type?: string;
    userId?: string;
    branchId?: string;
  }): Promise<AuditLogWithUser[]> {
    const where: Prisma.AuditLogWhereInput = {};
    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.userId) {
      where.userId = filters.userId;
    }
    if (filters.branchId) {
      where.branchId = filters.branchId;
    }
    return this.prisma.auditLog.findMany({
      where,
      include: this.include(),
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string): Promise<AuditLogWithUser> {
    const log = await this.prisma.auditLog.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!log) {
      throw new NotFoundException(`Audit log with id ${id} not found`);
    }
    return log;
  }

  create(dto: CreateAuditLogDto, user: RequestUser): Promise<AuditLogWithUser> {
    return this.prisma.auditLog.create({
      data: {
        role: dto.role,
        type: dto.type,
        object: dto.object,
        action: dto.action,
        branchId: dto.branchId,
        user: { connect: { id: user.userId } },
      },
      include: this.include(),
    });
  }

  async log(
    user: RequestUser,
    role: string,
    type: string,
    object: string,
    action: string,
    branchId?: string,
  ): Promise<AuditLog> {
    return this.prisma.auditLog.create({
      data: {
        userId: user.userId,
        role,
        type,
        object,
        action,
        branchId,
      },
    });
  }
}
