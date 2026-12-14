import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { ApprovalDelegationDto } from './dto/approval-delegation.dto';
import {
  approvalRoles,
  delegationInclude,
  delegationPeople,
  lockDelegations,
} from './approval-access';
import { localDay } from '../operations/operations.util';
import { PageQueryDto } from '../common/page-query.dto';

@Injectable()
export class ApprovalDelegationsService {
  constructor(private readonly db: PrismaService) {}
  private authorize(user: RequestUser, principalId = user.userId) {
    if (
      !approvalRoles.includes(user.role) ||
      (principalId !== user.userId &&
        !['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user.role))
    )
      throw new ForbiddenException(
        'Настраивать можно своё замещение; чужое — только администратору или руководству',
      );
  }
  candidates(user: RequestUser) {
    this.authorize(user);
    return this.db.user.findMany({
      where: { isActive: true, role: { in: approvalRoles } },
      select: delegationPeople,
      orderBy: { name: 'asc' },
    });
  }
  list(user: RequestUser, query = new PageQueryDto()) {
    this.authorize(user);
    const where = ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user.role)
      ? {}
      : { OR: [{ principalId: user.userId }, { deputyId: user.userId }] };
    return this.db.$transaction(async (tx) => {
      const [items, total] = await Promise.all([
        tx.approvalDelegation.findMany({
          where,
          include: delegationInclude,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        tx.approvalDelegation.count({ where }),
      ]);
      return { items, total, page: query.page, limit: query.limit };
    });
  }
  async create(dto: ApprovalDelegationDto, user: RequestUser) {
    const principalId = dto.principalId || user.userId;
    this.authorize(user, principalId);
    const startDate = new Date(dto.startDate),
      endDate = new Date(dto.endDate);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dto.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dto.endDate) ||
      !Number.isFinite(startDate.getTime()) ||
      !Number.isFinite(endDate.getTime()) ||
      startDate.getUTCFullYear() < 1900 ||
      startDate.getUTCFullYear() > 2100 ||
      endDate.getUTCFullYear() < 1900 ||
      endDate.getUTCFullYear() > 2100 ||
      startDate.toISOString().slice(0, 10) !== dto.startDate ||
      endDate.toISOString().slice(0, 10) !== dto.endDate ||
      endDate < startDate ||
      dto.endDate < localDay()
    )
      throw new BadRequestException(
        'Укажите корректный период замещения; дата окончания не должна быть в прошлом',
      );
    if (principalId === dto.deputyId)
      throw new BadRequestException(
        'Нельзя назначить заместителем самого себя',
      );
    const reason = dto.reason.trim();
    if (reason.length < 3 || reason.length > 500)
      throw new BadRequestException(
        'Укажите основание замещения от 3 до 500 символов',
      );
    return this.db.$transaction(async (tx) => {
      await lockDelegations(tx);
      const people = await tx.user.findMany({
        where: {
          id: { in: [principalId, dto.deputyId] },
          isActive: true,
          role: { in: approvalRoles },
        },
        select: { id: true },
      });
      if (people.length !== 2)
        throw new BadRequestException(
          'Оба участника должны быть действующими согласующими',
        );
      const overlap = await tx.approvalDelegation.findFirst({
        where: {
          revokedAt: null,
          startDate: { lte: endDate },
          endDate: { gte: startDate },
          OR: [
            { principalId },
            { principalId: dto.deputyId },
            { deputyId: principalId },
          ],
        },
      });
      if (overlap)
        throw new BadRequestException(
          'Период пересекается с другим назначением или создаёт цепочку замещения',
        );
      const delegation = await tx.approvalDelegation.create({
        data: {
          principalId,
          deputyId: dto.deputyId,
          startDate,
          endDate,
          reason,
          createdById: user.userId,
        },
        include: delegationInclude,
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Замещение согласующего',
          object: delegation.id,
          action: `Назначено: ${principalId} → ${dto.deputyId}; ${dto.startDate}–${dto.endDate}; ${reason}`,
        },
      });
      return delegation;
    });
  }
  async revoke(id: string, user: RequestUser) {
    this.authorize(user);
    return this.db.$transaction(async (tx) => {
      await lockDelegations(tx);
      const delegation = await tx.approvalDelegation.findUnique({
        where: { id },
      });
      if (!delegation) throw new NotFoundException('Замещение не найдено');
      this.authorize(user, delegation.principalId);
      if (delegation.revokedAt) return delegation;
      const result = await tx.approvalDelegation.update({
        where: { id },
        data: { revokedAt: new Date(), revokedById: user.userId },
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Замещение согласующего',
          object: id,
          action: 'Замещение отменено',
        },
      });
      return result;
    });
  }
}
