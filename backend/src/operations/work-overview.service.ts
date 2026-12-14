import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { dataScopeForUser, leaderDepartmentIds } from '../auth/data-scope';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { hasPermission } from '../auth/role-policy';
import { portalDateTime } from '../common/portal-time';
import { DocumentsService } from '../documents/documents.service';
import { GlobalTasksService } from '../global-tasks/global-tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { signedVacationOrder } from '../vacations/vacation-order';
import { advanceTotals, localDay } from './operations.util';

const pendingDocument: Prisma.DocumentWhereInput = {
  status: { in: ['На подпись', 'Подготовка приказа'] },
  rejected: false,
};
type MonthPeriod = { start: Date; end: Date; signed: { gte: Date; lt: Date } };

@Injectable()
export class WorkOverviewService {
  constructor(
    private readonly db: PrismaService,
    private readonly tasks: GlobalTasksService,
    private readonly documents: DocumentsService,
  ) {}

  async overview(user: RequestUser, requestedMonth?: string) {
    const today = localDay();
    const month = requestedMonth ?? today.slice(0, 7);
    if (
      typeof month !== 'string' ||
      !/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(month)
    )
      throw new BadRequestException('Укажите месяц в формате ГГГГ-ММ');
    const start = new Date(`${month}-01T00:00:00Z`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const period = {
      start,
      end,
      signed: {
        gte: portalDateTime(start.toISOString().slice(0, 10), '00:00'),
        lt: portalDateTime(end.toISOString().slice(0, 10), '00:00'),
      },
    };
    if (user.role === 'HR') return this.hr(user, today, period);
    if (user.role === 'ACCOUNTING') return this.finance(user, period);
    if (
      hasPermission(user.role, 'dashboard:area') ||
      hasPermission(user.role, 'dashboard:company')
    )
      return this.team(user, today, period);
    throw new ForbiddenException('Рабочая сводка для этой роли недоступна');
  }

  private async onLeave(today: string, departmentId?: Prisma.StringFilter) {
    const day = new Date(today);
    const nextDay = new Date(day.getTime() + 86400000);
    const period = {
      startDate: { lt: nextDay },
      endDate: { gte: day },
      departmentId,
    };
    const [orders, legacy] = await Promise.all([
      this.db.document.findMany({
        where: { ...signedVacationOrder, ...period },
        select: { personId: true },
        distinct: ['personId'],
      }),
      this.db.vacation.findMany({
        where: { ...period, status: { in: ['В отпуске', 'Завершен'] } },
        select: { personId: true },
        distinct: ['personId'],
      }),
    ]);
    return new Set([...orders, ...legacy].map((item) => item.personId)).size;
  }

  private signedBetween(period: MonthPeriod): Prisma.DocumentWhereInput {
    return {
      status: 'Подписан',
      rejected: false,
      signedAt: period.signed,
      signing: { verifiedAt: { not: null } },
    };
  }

  private async team(user: RequestUser, today: string, period: MonthPeriod) {
    const scope = dataScopeForUser(user);
    if (scope.kind === 'unassigned' || scope.kind === 'self')
      return { kind: 'unassigned' as const };
    const [departmentIds, name] = await Promise.all([
      leaderDepartmentIds(user, this.db),
      scope.kind === 'organization'
        ? this.db.organization.findUnique({
            where: { id: scope.organizationId },
            select: { name: true },
          })
        : scope.kind === 'department'
          ? this.db.department.findUnique({
              where: { id: scope.departmentId },
              select: { name: true },
            })
          : { name: 'Вся компания' },
    ]);
    if (!name) return { kind: 'unassigned' as const };
    const departmentId =
      departmentIds === null ? undefined : { in: [...departmentIds] };
    const [tasks, employees, onLeave, pending, signed] = await Promise.all([
      this.tasks.findTeam(user),
      this.db.person.count({
        where: { departmentId, status: 'active', hireRequired: false },
      }),
      this.onLeave(today, departmentId),
      this.db.document.count({ where: { departmentId, ...pendingDocument } }),
      this.db.document.count({
        where: { departmentId, ...this.signedBetween(period) },
      }),
    ]);
    const active = tasks.filter((task) => task.status !== 'Выполнено');
    const dated = active
      .flatMap(({ id, title, dueDate, owners }) =>
        dueDate ? [{ id, title, dueDate, owners }] : [],
      )
      .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
    const overdue = dated.filter(
      (task) => localDay(task.dueDate) < today,
    ).length;
    const completed = tasks.filter((task) => {
      if (task.status !== 'Выполнено') return false;
      const latest = Math.max(
        ...task.assignments.map(
          (assignment) => assignment.completedAt?.getTime() ?? 0,
        ),
      );
      return (
        latest >= period.signed.gte.getTime() &&
        latest < period.signed.lt.getTime()
      );
    }).length;
    return {
      kind: 'team' as const,
      scope: scope.kind,
      name: name.name,
      employees,
      onLeave,
      pending,
      signed,
      tasks: { active: active.length, overdue, completed },
      nextTasks: dated.slice(0, 3),
    };
  }

  private async hr(user: RequestUser, today: string, period: MonthPeriod) {
    const access = await this.documents.accessWhere(user);
    const orders: Prisma.DocumentWhereInput = {
      type: 'HR_CHANGE',
      AND: [access],
    };
    const [onLeave, vacationOrders, awaitingOrder, pending, signed] =
      await Promise.all([
        this.onLeave(today),
        this.db.document.count({
          where: {
            ...signedVacationOrder,
            AND: [
              access,
              { startDate: { lt: period.end }, endDate: { gte: period.start } },
            ],
          },
        }),
        this.db.document.count({
          where: {
            type: 'LEAVE',
            status: 'Подготовка приказа',
            rejected: false,
            AND: [access],
          },
        }),
        this.db.document.count({
          where: {
            ...orders,
            status: { in: ['На подпись автора', 'На подпись'] },
            rejected: false,
          },
        }),
        this.db.document.count({
          where: { ...orders, ...this.signedBetween(period) },
        }),
      ]);
    return {
      kind: 'hr' as const,
      onLeave,
      vacationOrders,
      awaitingOrder,
      pending,
      signed,
    };
  }

  private async finance(user: RequestUser, period: MonthPeriod) {
    const document: Prisma.DocumentWhereInput = {
      type: 'ADVANCE',
      status: 'Подписан',
      rejected: false,
      signing: { verifiedAt: { not: null } },
      AND: [await this.documents.accessWhere(user)],
    };
    const [pending, posted, entries] = await Promise.all([
      this.db.advanceExpense.count({ where: { document, state: 'pending' } }),
      this.db.advanceExpense.aggregate({
        where: {
          document,
          state: 'accepted',
          signature: { verifiedAt: period.signed },
        },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.db.advanceEntry.groupBy({
        where: { document },
        by: ['kind'],
        _sum: { amount: true },
      }),
    ]);
    const totals = advanceTotals(
      entries.map((entry) => ({ kind: entry.kind, amount: entry._sum.amount })),
    );
    return {
      kind: 'finance' as const,
      pending,
      posted: posted._count._all,
      postedAmount: Number(posted._sum.amount ?? 0),
      ...totals,
    };
  }
}
