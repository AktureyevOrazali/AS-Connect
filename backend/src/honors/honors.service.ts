import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HonorNomination, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import {
  CreateHonorDto,
  HonorAssessmentDto,
  HonorCandidateQueryDto,
  HonorQueryDto,
} from './honors.dto';

@Injectable()
export class HonorsService {
  constructor(private readonly prisma: PrismaService) {}

  private canNominate(user: RequestUser) {
    return [
      'ADMIN',
      'DIRECTOR',
      'DEPUTY',
      'BRANCH_DIRECTOR',
      'MANAGER',
    ].includes(user.role);
  }

  private async scope(user: RequestUser): Promise<readonly string[] | null> {
    if (!this.canNominate(user))
      throw new ForbiddenException(
        'Назначать сотрудников могут только руководители',
      );
    if (['ADMIN', 'DIRECTOR'].includes(user.role)) return null;
    const tree = await this.prisma.department.findMany({
      select: { id: true, parentId: true, organizationId: true },
    });
    return departmentIdsForScope(dataScopeForUser(user), tree) || [];
  }

  private canManage(
    item: HonorNomination,
    user: RequestUser,
    ids: readonly string[] | null,
  ) {
    return (
      this.canNominate(user) &&
      (ids === null ||
        (!!item.departmentId && ids.includes(item.departmentId))) &&
      (item.nominatorId === user.userId ||
        ['ADMIN', 'DIRECTOR'].includes(user.role))
    );
  }

  private assertMonth(month: string) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Qyzylorda',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const current = `${parts.find((p) => p.type === 'year')!.value}-${parts.find((p) => p.type === 'month')!.value}`;
    if (month > current)
      throw new BadRequestException(
        'Нельзя назначить сотрудника за будущий месяц',
      );
  }

  async board(query: HonorQueryDto, user: RequestUser) {
    const ids = this.canNominate(user) ? await this.scope(user) : [];
    const where = {
      month: query.month,
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    };
    const [items, total, departments] = await this.prisma.$transaction(
      [
        this.prisma.honorNomination.findMany({
          where,
          orderBy: [{ score: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
          take: 10,
        }),
        this.prisma.honorNomination.count({ where }),
        this.prisma.honorNomination.findMany({
          where: { month: query.month },
          distinct: ['departmentId'],
          select: { departmentId: true, departmentName: true },
          orderBy: { departmentName: 'asc' },
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      month: query.month,
      total,
      canNominate: this.canNominate(user) && (ids === null || ids.length > 0),
      departments,
      items: items.map((item, index) => ({
        ...item,
        rank: index + 1,
        canManage: this.canManage(item, user, ids),
      })),
    };
  }

  async candidates(query: HonorCandidateQueryDto, user: RequestUser) {
    const ids = await this.scope(user);
    return this.prisma.person.findMany({
      where: {
        AND: [
          { OR: [{ status: null }, { status: { not: 'fired' } }] },
          { id: { not: user.personId || '__unlinked__' } },
          ...(ids === null ? [] : [{ departmentId: { in: [...ids] } }]),
          ...(query.departmentId ? [{ departmentId: query.departmentId }] : []),
          { honors: { none: { month: query.month } } },
          ...(query.search?.trim()
            ? [
                {
                  name: {
                    contains: query.search.trim(),
                    mode: 'insensitive' as const,
                  },
                },
              ]
            : []),
        ],
      },
      select: {
        id: true,
        name: true,
        position: true,
        department: { select: { name: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: 50,
    });
  }

  async nominations(query: HonorQueryDto, user: RequestUser) {
    const ids = await this.scope(user);
    const items = await this.prisma.honorNomination.findMany({
      where: {
        month: query.month,
        ...(ids === null
          ? {}
          : { departmentId: { in: [...ids] }, nominatorId: user.userId }),
      },
      orderBy: [{ score: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });
    return items.map((item) => ({
      ...item,
      canManage: this.canManage(item, user, ids),
    }));
  }

  async create(dto: CreateHonorDto, user: RequestUser) {
    const ids = await this.scope(user);
    this.assertMonth(dto.month);
    if (dto.personId === user.personId)
      throw new ForbiddenException('Выберите другого сотрудника');
    const person = await this.prisma.person.findUnique({
      where: { id: dto.personId },
      include: { department: true },
    });
    if (!person || person.status === 'fired')
      throw new BadRequestException('Сотрудник недоступен для назначения');
    if (
      ids !== null &&
      (!person.departmentId || !ids.includes(person.departmentId))
    )
      throw new ForbiddenException(
        'Можно назначать только сотрудников своих подразделений',
      );
    const nominator = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
      select: { name: true },
    });
    try {
      return await this.prisma.honorNomination.create({
        data: {
          ...dto,
          nominatorId: user.userId,
          employeeName: person.name,
          position: person.position,
          departmentId: person.departmentId,
          departmentName: person.department?.name || 'Без подразделения',
          nominatorName: nominator.name,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException('Сотрудник уже назначен в этом месяце');
      throw error;
    }
  }

  private async editable(id: string, user: RequestUser) {
    const ids = await this.scope(user);
    const item = await this.prisma.honorNomination.findUnique({
      where: { id },
    });
    if (!item) throw new NotFoundException('Назначение не найдено');
    if (!this.canManage(item, user, ids))
      throw new ForbiddenException('Нет доступа к этому назначению');
    return item;
  }

  async update(id: string, dto: HonorAssessmentDto, user: RequestUser) {
    await this.editable(id, user);
    return this.prisma.honorNomination.update({ where: { id }, data: dto });
  }

  async remove(id: string, user: RequestUser) {
    await this.editable(id, user);
    return this.prisma.honorNomination.delete({ where: { id } });
  }
}
