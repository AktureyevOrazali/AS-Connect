import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateVacationDto,
  UpdateVacationDto,
  VacationStatus,
} from './dto/create-vacation.dto';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import { localDay } from '../operations/operations.util';
import { signedVacationOrder } from './vacation-order';

const VACATION_INCLUDE = {
  person: {
    select: { id: true, name: true, position: true, departmentId: true },
  },
  department: {
    select: {
      id: true,
      name: true,
      organizationId: true,
      organization: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.VacationInclude;

const ORDER_SELECT = {
  ...VACATION_INCLUDE,
  id: true,
  personId: true,
  departmentId: true,
  startDate: true,
  endDate: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DocumentSelect;

function parseDate(value?: string | Date | null): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value;
  const date = new Date(value);
  if (
    Number.isFinite(date.getTime()) &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    date.toISOString().slice(0, 10) !== value
  )
    return undefined;
  return isNaN(date.getTime()) ? undefined : date;
}

function validatePeriod(start: Date | undefined, end: Date | undefined) {
  if (
    !start ||
    !end ||
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end < start
  )
    throw new BadRequestException(
      'Укажите корректный период отпуска: окончание не раньше начала',
    );
}

type VacationWithRelations = Prisma.VacationGetPayload<{
  include: typeof VACATION_INCLUDE;
}>;

function requiresSignature(status?: string | null) {
  return (
    status === VacationStatus.ACTIVE || status === VacationStatus.COMPLETED
  );
}

function orderVacation(
  order: Prisma.DocumentGetPayload<{ select: typeof ORDER_SELECT }>,
  today: string,
) {
  const { startDate, endDate } = order;
  if (!startDate || !endDate || endDate < startDate) return null;
  const start = startDate.toISOString().slice(0, 10);
  const end = endDate.toISOString().slice(0, 10);
  const status =
    today < start
      ? 'Подтверждён'
      : today > end
        ? VacationStatus.COMPLETED
        : VacationStatus.ACTIVE;
  return {
    ...order,
    startDate,
    endDate,
    status,
    orderId: order.id,
    readOnly: true,
  };
}

function manualVacation(vacation: VacationWithRelations) {
  return {
    ...vacation,
    orderId: null,
    readOnly: requiresSignature(vacation.status),
  };
}

@Injectable()
export class VacationsService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return VACATION_INCLUDE;
  }

  async balances() {
    return this.prisma.$transaction(
      async (tx) => {
        const latest = await tx.vacationBalance.findFirst({
          orderBy: { asOf: 'desc' },
          select: { asOf: true },
        });
        if (!latest) return { asOf: null, items: [] };
        const items = await tx.vacationBalance.findMany({
          where: { asOf: latest.asOf },
          select: {
            person: { select: { id: true, name: true } },
            organization: { select: { id: true, name: true } },
            hireDate: true,
            accruedDays: true,
            usedDays: true,
            remainingDays: true,
            sourceSheet: true,
            sourceRow: true,
          },
          orderBy: [
            { organization: { name: 'asc' } },
            { person: { name: 'asc' } },
            { personId: 'asc' },
          ],
        });
        return { asOf: latest.asOf, items };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private async allowedDepartmentIds(
    user: RequestUser,
  ): Promise<readonly string[] | null> {
    if (['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(user.role)) return null;
    const scope = dataScopeForUser(user);
    if (scope.kind !== 'department' && scope.kind !== 'organization') return [];
    const tree = await this.prisma.department.findMany({
      select: { id: true, parentId: true, organizationId: true },
    });
    return departmentIdsForScope(scope, tree) || [];
  }

  async findAll(
    filters: {
      departmentId?: string;
      status?: string;
    },
    user: RequestUser,
  ) {
    const ids = await this.allowedDepartmentIds(user);
    if (
      filters.departmentId &&
      ids !== null &&
      !ids.includes(filters.departmentId)
    )
      return [];
    const departmentId =
      filters.departmentId || (ids === null ? undefined : { in: [...ids] });
    const [manual, orders] = await Promise.all([
      this.prisma.vacation.findMany({
        where: { departmentId },
        include: this.include(),
      }),
      this.prisma.document.findMany({
        where: { ...signedVacationOrder, departmentId },
        select: ORDER_SELECT,
      }),
    ]);
    const today = localDay();
    const signed = orders
      .map((order) => orderVacation(order, today))
      .filter((item) => item !== null);
    const period = (item: {
      personId: string;
      startDate: Date;
      endDate: Date;
    }) =>
      [
        item.personId,
        item.startDate.toISOString().slice(0, 10),
        item.endDate.toISOString().slice(0, 10),
      ].join(':');
    const signedPeriods = new Set(signed.map(period));
    return [
      ...signed,
      ...manual
        .filter((item) => !signedPeriods.has(period(item)))
        .map(manualVacation),
    ]
      .filter((item) => !filters.status || item.status === filters.status)
      .sort(
        (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
      );
  }

  async findOne(id: string, user: RequestUser) {
    const ids = await this.allowedDepartmentIds(user);
    const departmentId = ids === null ? undefined : { in: [...ids] };
    const vacation = await this.prisma.vacation.findFirst({
      where: { id, departmentId },
      include: this.include(),
    });
    if (vacation) return manualVacation(vacation);
    const order = await this.prisma.document.findFirst({
      where: { ...signedVacationOrder, id, departmentId },
      select: ORDER_SELECT,
    });
    const signed = order && orderVacation(order, localDay());
    if (!signed)
      throw new NotFoundException(`Vacation with id ${id} not found`);
    return signed;
  }

  async create(
    dto: CreateVacationDto,
    user: RequestUser,
  ): Promise<VacationWithRelations> {
    if (requiresSignature(dto.status))
      throw new BadRequestException(
        'Для подтверждения отпуска подпишите приказ ЭЦП.',
      );
    validatePeriod(parseDate(dto.startDate), parseDate(dto.endDate));
    const allowedDepartments = await this.allowedDepartmentIds(user);
    if (
      allowedDepartments !== null &&
      !allowedDepartments.includes(dto.departmentId)
    )
      throw new ForbiddenException('Нет доступа к подразделению.');
    const person = await this.prisma.person.findFirst({
      where: { id: dto.personId, departmentId: dto.departmentId },
      select: { id: true },
    });
    if (!person)
      throw new ForbiddenException(
        'Сотрудник не относится к выбранному подразделению.',
      );
    const { departmentId, personId, status, startDate, endDate } = dto;
    return this.prisma.vacation.create({
      data: {
        status: status ?? undefined,
        startDate: parseDate(startDate) as Date,
        endDate: parseDate(endDate) as Date,
        department: { connect: { id: departmentId } },
        person: { connect: { id: personId } },
      },
      include: this.include(),
    });
  }

  async update(
    id: string,
    dto: UpdateVacationDto,
    user: RequestUser,
  ): Promise<VacationWithRelations> {
    const current = await this.findOne(id, user);
    if (current.readOnly || requiresSignature(dto.status))
      throw new BadRequestException(
        'Подтверждённый отпуск оформляется подписанным приказом.',
      );
    validatePeriod(
      parseDate(dto.startDate ?? current.startDate),
      parseDate(dto.endDate ?? current.endDate),
    );
    const nextDepartmentId = dto.departmentId ?? current.departmentId;
    const nextPersonId = dto.personId ?? current.personId;
    const allowedDepartments = await this.allowedDepartmentIds(user);
    if (
      allowedDepartments !== null &&
      !allowedDepartments.includes(nextDepartmentId)
    )
      throw new ForbiddenException('Нет доступа к подразделению.');
    if (dto.departmentId !== undefined || dto.personId !== undefined) {
      const person = await this.prisma.person.findFirst({
        where: { id: nextPersonId, departmentId: nextDepartmentId },
        select: { id: true },
      });
      if (!person)
        throw new ForbiddenException(
          'Сотрудник не относится к выбранному подразделению.',
        );
    }
    const data: Prisma.VacationUpdateInput = {};
    if (dto.departmentId)
      data.department = { connect: { id: dto.departmentId } };
    if (dto.personId) data.person = { connect: { id: dto.personId } };
    if (dto.status != null) data.status = dto.status;
    if (dto.startDate !== undefined) data.startDate = parseDate(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = parseDate(dto.endDate);
    return this.prisma.vacation.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  async remove(id: string, user: RequestUser) {
    if ((await this.findOne(id, user)).readOnly)
      throw new BadRequestException(
        'Подтверждённый отпуск нельзя удалить из календаря.',
      );
    return this.prisma.vacation.delete({ where: { id } });
  }
}
