import { personalTaskScope } from '../global-tasks/task-scope';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { DocumentsService } from '../documents/documents.service';
import { TimesheetService } from '../timesheet/timesheet.service';
import { canonicalRecords } from '../timesheet/timesheet-record.util';
import {
  automaticRoute,
  finalApprovalRole,
} from '../documents/automatic-route';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import { hasPermission } from '../auth/role-policy';
import {
  ReportCacheService,
  reportKey,
  type ReportFilters,
} from '../common/report-cache.service';
import {
  AdvanceEntryDto,
  ApprovalRuleDto,
  CloseMonthDto,
  ReviewDayDto,
} from './operations.dto';
import {
  advanceTotals,
  attendanceFingerprint,
  fingerprint,
  localDay,
} from './operations.util';

const reviewers = [
  'ADMIN',
  'DIRECTOR',
  'DEPUTY',
  'HR',
  'MANAGER',
  'BRANCH_DIRECTOR',
];
const moneyRoles = ['ADMIN', 'DIRECTOR', 'DEPUTY', 'ACCOUNTING'];
import { orderActions, type ActionDeadline } from './attention.util';
export interface AttentionItem extends ActionDeadline {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
  priority: number;
  date: string;
}
@Injectable()
export class OperationsService {
  constructor(
    private readonly db: PrismaService,
    private readonly documents: DocumentsService,
    private readonly timesheet: TimesheetService,
    @Optional() private readonly reportCache?: ReportCacheService,
  ) {}
  async scope(user: RequestUser): Promise<{
    personId?: string;
    departmentId?: string;
    departmentIds?: readonly string[];
  }> {
    const account = await this.db.user.findUnique({
      where: { id: user.userId },
      include: { person: true },
    });
    if (!account?.isActive)
      throw new ForbiddenException('Учётная запись недоступна');
    if (user.role === 'NONE')
      return {
        personId: account.personId || '00000000-0000-0000-0000-000000000000',
      };
    if (user.role !== 'DIRECTOR') {
      const dataScope = dataScopeForUser({
        userId: user.userId,
        role: user.role,
        personId: account.personId,
        departmentId: account.person?.departmentId ?? null,
        managedOrganizationId: account.managedOrganizationId,
      });
      if (dataScope.kind !== 'department' && dataScope.kind !== 'organization')
        throw new ForbiddenException(
          'Укажите подразделение руководителя в карточке сотрудника',
        );
      const tree = await this.db.department.findMany({
        select: { id: true, parentId: true, organizationId: true },
      });
      return {
        departmentId:
          dataScope.kind === 'department' ? dataScope.departmentId : undefined,
        departmentIds: departmentIdsForScope(dataScope, tree) || [],
      };
    }
    return {};
  }
  reviewAccess(user: RequestUser) {
    if (!reviewers.includes(user.role))
      throw new ForbiddenException(
        'Проверка табеля доступна HR и руководителям',
      );
  }
  async personAccess(id: string, user: RequestUser) {
    const scope = await this.scope(user);
    const person = await this.db.person.findFirst({
      where: {
        id,
        ...(scope.personId
          ? {
              id:
                scope.personId === id
                  ? id
                  : '00000000-0000-0000-0000-000000000000',
            }
          : {}),
        ...(scope.departmentIds
          ? { departmentId: { in: [...scope.departmentIds] } }
          : scope.departmentId
            ? { departmentId: scope.departmentId }
            : {}),
      },
      include: { department: { include: { organization: true } } },
    });
    if (!person) throw new ForbiddenException('Нет доступа к сотруднику');
    return person;
  }
  async attention(
    user: RequestUser,
    withAttendance = true,
  ): Promise<{ items: AttentionItem[]; checkedAt: string }> {
    const today = localDay(),
      month = today.slice(0, 7);
    const [docs, tasks, advances] = await Promise.all([
      this.documents.findAll({}, user),
      this.db.globalTask.findMany({
        where: personalTaskScope(user, true),
        include: {
          assignments: { where: { personId: user.personId || '__unlinked__' } },
        },
      }),
      this.advances(user),
    ]);
    const items: AttentionItem[] = [];
    const claims = await this.db.advanceExpense.findMany({
      where: {
        documentId: {
          in: docs.filter((d) => d.type === 'ADVANCE').map((d) => d.id),
        },
        state: 'pending',
      },
    });
    if (moneyRoles.includes(user.role))
      for (const claim of claims)
        items.push({
          id: `expense:${claim.id}`,
          kind: 'advance',
          title: 'Расход на проверку',
          detail: `${Number(claim.amount)} ₸ · ${claim.note}`,
          href: `/advance-ledger?document=${claim.documentId}`,
          priority: 1,
          date: claim.createdAt.toISOString(),
          actionLabel: 'Проверить расход',
        });
    for (const doc of docs) {
      const href = `/service-docs?scope=all&document=${doc.id}`;
      if (
        doc.status === 'Подготовка приказа' &&
        doc.approvalSteps.some(
          (step) =>
            step.position === doc.approvalSteps.length - 1 &&
            step.state === 'signed' &&
            [step.userId, step.actedById].includes(user.userId),
        )
      )
        items.push({
          id: `prepare-order:${doc.id}:${doc.updatedAt.toISOString()}`,
          kind: 'signature',
          title: doc.personnelOrder
            ? 'Подготовить приказ к отправке'
            : 'Создать приказ по заявлению',
          detail: `${doc.person.name} · ${doc.subject || 'Заявление'}`,
          href,
          priority: 0,
          date: doc.updatedAt.toISOString(),
          actionLabel: doc.personnelOrder ? 'Открыть приказ' : 'Создать приказ',
        });
      if (
        ['На подпись автора', 'На подпись'].includes(doc.status) &&
        !(
          doc.sourceDocumentId &&
          doc.status === 'На подпись' &&
          doc.sourceDocument?.status === 'На подпись'
        ) &&
        (doc.approvalAccess?.canAct ?? doc.approverId === user.userId)
      )
        items.push({
          id: `sign:${doc.id}:${doc.stage}:${doc.submittedAt?.toISOString()}`,
          kind: 'signature',
          title: doc.subject || 'Документ на подпись',
          detail: `${doc.author.name} · этап ${doc.stage}. ${doc.approvalAccess?.actingFor ? `Вы замещаете ${doc.approvalAccess.actingFor.name}. ` : ''}Документ ожидает вашего решения.`,
          href,
          priority: 0,
          date: (doc.submittedAt || doc.createdAt).toISOString(),
          actionLabel: doc.personnelOrder
            ? 'Рассмотреть заявление и приказ'
            : 'Рассмотреть и подписать',
          dueAt: doc.approvalSteps
            .find(
              (step) =>
                step.userId === doc.approverId && step.state === 'pending',
            )
            ?.dueAt?.toISOString(),
          dueKind: 'instant',
        });
      if (
        doc.status === 'Отклонено' &&
        doc.authorId === user.userId &&
        !(
          doc.sourceDocumentId &&
          doc.sourceDocument?.status === 'Подготовка приказа'
        )
      )
        items.push({
          id: `returned:${doc.id}:${doc.updatedAt.toISOString()}`,
          kind: 'returned',
          title: doc.subject || 'Возвращённый документ',
          detail: 'Исправьте замечания и отправьте повторно',
          href,
          priority: 1,
          date: doc.updatedAt.toISOString(),
          actionLabel: 'Исправить документ',
        });
    }
    for (const task of tasks) {
      const overdue =
        task.dueDate && task.dueDate.toISOString().slice(0, 10) < today;
      const started =
        (task.selfAssigned && task.status === 'В работе') ||
        task.assignments.some((assignment) => assignment.status === 'В работе');
      items.push({
        id: (overdue ? 'task-overdue:' : 'task:') + task.id,
        kind: 'task',
        title: task.title,
        detail: started
          ? 'Вы начали выполнение задачи. Завершите её после выполнения.'
          : 'Задача назначена вам. Откройте её и начните выполнение.',
        href: '/tasks?task=' + task.id,
        priority: 1,
        date: (task.dueDate || task.createdAt).toISOString(),
        dueAt: task.dueDate?.toISOString(),
        dueKind: 'day',
        actionLabel: started ? 'Продолжить задачу' : 'Начать задачу',
      });
    }
    const pendingAmounts = new Map<string, number>();
    for (const claim of claims)
      pendingAmounts.set(
        claim.documentId,
        (pendingAmounts.get(claim.documentId) || 0) + Number(claim.amount),
      );
    for (const advance of advances)
      if (
        advance.balance > 0 &&
        (moneyRoles.includes(user.role) ||
          Math.round(advance.balance * 100) >
            Math.round((pendingAmounts.get(advance.document.id) || 0) * 100)) &&
        (moneyRoles.includes(user.role) ||
          advance.document.personId === user.personId ||
          advance.document.authorId === user.userId)
      )
        items.push({
          id: `advance:${advance.document.id}:${advance.document.endDate?.toISOString() || 'no-deadline'}`,
          kind: 'advance',
          title: advance.document.subject || 'Аванс',
          detail: `Не закрыто: ${advance.balance.toLocaleString('ru')} ₸`,
          href: `${moneyRoles.includes(user.role) ? '/advance-ledger' : '/my-advance-reports'}?document=${advance.document.id}`,
          priority: 1,
          date: (
            advance.document.endDate || advance.document.createdAt
          ).toISOString(),
          dueAt: advance.document.endDate?.toISOString(),
          dueKind: 'day',
          actionLabel: moneyRoles.includes(user.role)
            ? 'Проверить остаток'
            : 'Подать авансовый отчёт',
        });
    if (withAttendance && hasPermission(user.role, 'attendance:review')) {
      // An unavailable attendance scope must not hide personal tasks/documents.
      // Other failures still propagate; no broader attendance access is granted.
      const review = await this.reviews(month, undefined, user).catch(
        (error: unknown) => {
          if (error instanceof ForbiddenException) return null;
          throw error;
        },
      );
      for (const day of (review?.days || []).filter(
        (day) => day.needsReview && !day.reviewed,
      ))
        items.push({
          id: `attendance:${day.personId}:${day.date}:${day.hash}`,
          kind: 'attendance',
          title: `${day.personName} · ${day.date}`,
          detail: day.flags.map((flag) => flag.label).join('; '),
          href: `/attendance-review?month=${month}&person=${day.personId}&date=${day.date}`,
          priority: 2,
          date: day.date,
          actionLabel: 'Проверить табель',
        });
    }
    return {
      items: orderActions(items),
      checkedAt: new Date().toISOString(),
    };
  }
  async notifications(user: RequestUser) {
    const queue = await this.attention(user, false);
    const docs = await this.documents.findAll({}, user);
    const items = queue.items.filter(
      (item) =>
        item.kind !== 'attendance' &&
        (!['task', 'advance'].includes(item.kind) ||
          item.overdue ||
          item.id.startsWith('expense:')),
    );
    for (const doc of docs)
      if (
        (doc.authorId === user.userId ||
          (doc.sourceDocumentId && doc.personId === user.personId)) &&
        doc.status === 'Подписан' &&
        (!doc.personnelOrder || doc.personnelOrder.status === 'Подписан') &&
        doc.signedAt
      )
        items.push({
          id: `signed:${doc.id}:${doc.signedAt.toISOString()}`,
          kind: 'signed',
          title: doc.subject || 'Документ подписан',
          detail: 'Согласование завершено, ЭЦП проверена',
          href: `/service-docs?scope=mine&document=${doc.id}`,
          priority: 2,
          date: doc.signedAt.toISOString(),
        });
    for (const doc of docs) {
      if (
        doc.status !== 'Отказано' ||
        (doc.authorId !== user.userId && doc.personId !== user.personId)
      )
        continue;
      const fields =
        doc.data && typeof doc.data === 'object' && !Array.isArray(doc.data)
          ? doc.data
          : {};
      items.push({
        id: `refused:${doc.id}:${doc.updatedAt.toISOString()}`,
        kind: 'rejected',
        title: `${doc.subject || 'Документ'} · отказано`,
        detail:
          typeof fields.rejectionReason === 'string'
            ? fields.rejectionReason
            : typeof fields.reason === 'string'
              ? fields.reason
              : 'Смотрите решение в карточке документа',
        href: `/service-docs?scope=mine&document=${doc.id}`,
        priority: 2,
        date: doc.updatedAt.toISOString(),
      });
    }
    const employeeAssignments = user.personId
      ? await this.db.globalTaskAssignment.findMany({
          where: { personId: user.personId },
          include: { task: true },
        })
      : [];
    const selfTasks = await this.db.globalTask.findMany({
      where: { selfAssigned: true, creatorId: user.userId },
    });
    const assignments = [
      ...employeeAssignments,
      ...selfTasks.map((task) => ({
        id: task.id,
        taskId: task.id,
        task,
        status: task.status,
        createdAt: task.createdAt,
      })),
    ];
    for (const assignment of assignments) {
      items.push({
        id: 'task-assigned:' + assignment.id,
        kind: 'task',
        title: assignment.task.title,
        detail: 'Назначена задача',
        href: '/tasks?task=' + assignment.taskId,
        priority: 1,
        date: assignment.createdAt.toISOString(),
      });
      if (assignment.status !== 'Выполнено' && assignment.task.dueDate) {
        const remaining =
          (Date.parse(assignment.task.dueDate.toISOString().slice(0, 10)) -
            Date.parse(localDay())) /
          86400000;
        if (remaining >= 0 && remaining <= 3)
          items.push({
            id: 'task-due:' + assignment.id,
            kind: 'task',
            title: assignment.task.title,
            detail:
              'Срок: ' + assignment.task.dueDate.toISOString().slice(0, 10),
            href: '/tasks?task=' + assignment.taskId,
            priority: 1,
            date: assignment.task.dueDate.toISOString(),
          });
      }
    }
    const completed = await this.db.globalTaskAssignment.findMany({
      where: { task: { creatorId: user.userId }, completedAt: { not: null } },
      include: { task: true, person: { select: { name: true } } },
    });
    for (const assignment of completed)
      items.push({
        id: 'task-completed:' + assignment.id,
        kind: 'task',
        title: assignment.task.title,
        detail: 'Выполнил: ' + assignment.person.name,
        href: '/tasks?task=' + assignment.taskId,
        priority: 2,
        date: assignment.completedAt!.toISOString(),
      });
    const read = await this.db.notificationRead.findMany({
      where: { userId: user.userId },
    });
    const expenses = await this.db.advanceExpense.findMany({
      where: {
        claimantId: user.userId,
        state: { in: ['accepted', 'rejected'] },
        documentId: { in: docs.map((d) => d.id) },
      },
    });
    for (const expense of expenses)
      items.push({
        id: `expense:${expense.id}:${expense.state}`,
        kind: 'advance',
        title:
          expense.state === 'accepted' ? 'Расход принят' : 'Расход отклонён',
        detail: `${Number(expense.amount)} ₸ · ${expense.reason}`,
        href: `/advance-ledger?document=${expense.documentId}`,
        priority: 1,
        date: (expense.reviewedAt || expense.createdAt).toISOString(),
      });
    const keys = new Set(read.map((item) => item.eventId));
    return items
      .map((item) => ({ ...item, read: keys.has(item.id) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }
  async markRead(id: string, user: RequestUser) {
    if (!(await this.notifications(user)).some((item) => item.id === id))
      throw new NotFoundException('Уведомление недоступно');
    return this.db.notificationRead.upsert({
      where: { userId_eventId: { userId: user.userId, eventId: id } },
      create: { userId: user.userId, eventId: id },
      update: { readAt: new Date() },
    });
  }
  async reviews(
    month: string,
    departmentId: string | undefined,
    user: RequestUser,
  ) {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month || '') ||
      Number(month.slice(0, 4)) < 1900 ||
      Number(month.slice(0, 4)) > 2100
    )
      throw new BadRequestException('Укажите месяц YYYY-MM');
    const scope = await this.scope(user);
    if (
      departmentId &&
      scope.departmentIds &&
      !scope.departmentIds.includes(departmentId)
    )
      throw new ForbiddenException('Нет доступа к подразделению');
    const [year, number] = month.split('-').map(Number);
    const filters = {
      year,
      month: number,
      ...scope,
      departmentId: scope.departmentIds
        ? undefined
        : scope.departmentId || departmentId,
      departmentIds: scope.departmentIds,
    };
    const canReview = reviewers.includes(user.role);
    const load = () =>
      this.buildReviews(month, filters, canReview, scope.departmentId);
    return this.reportCache
      ? this.reportCache.remember(
          reportKey(
            `reviews:${canReview}:${scope.departmentId || ''}`,
            filters,
            null,
          ),
          load,
        )
      : load();
  }

  private async buildReviews(
    month: string,
    filters: ReportFilters,
    canReview: boolean,
    effectiveDepartmentId?: string,
  ) {
    const number = filters.month;
    const year = filters.year;
    const report = await this.timesheet.getAttendanceReport(filters);
    const start = new Date(month + '-01T00:00:00Z'),
      end = new Date(Date.UTC(year, number, 1));
    const records = canonicalRecords(
      await this.db.timesheetRecord.findMany({
        where: { date: { gte: start, lt: end } },
      }),
    );
    const recordMap = new Map(
      records.map((record) => [
        record.personId + ':' + record.date.toISOString().slice(0, 10),
        record,
      ]),
    );
    const marks = await this.db.timesheetReview.findMany({
      where: { date: { gte: start, lt: end } },
    });
    const markMap = new Map(
      marks.map((mark) => [
        mark.personId + ':' + mark.date.toISOString().slice(0, 10),
        mark,
      ]),
    );
    const people = await this.db.user.findMany({
      where: { id: { in: [...new Set(marks.map((mark) => mark.reviewedBy))] } },
      select: { id: true, name: true },
    });
    const today = localDay();
    return {
      ...report,
      canReview,
      effectiveDepartmentId,
      days: report.days
        .filter((day) => day.date <= today)
        .map((day) => {
          const record = recordMap.get(day.personId + ':' + day.date);
          const hash = attendanceFingerprint(day, record),
            mark = markMap.get(day.personId + ':' + day.date);
          return {
            ...day,
            hash,
            hours: record?.hours ?? null,
            needsReview:
              day.status === 'review' ||
              day.flags.some((flag) => flag.severity === 'critical'),
            reviewed: mark?.hash === hash,
            review:
              mark?.hash === hash
                ? {
                    reason: mark.reason,
                    at: mark.reviewedAt,
                    by:
                      people.find((p) => p.id === mark.reviewedBy)?.name ||
                      mark.reviewedBy,
                  }
                : null,
          };
        }),
    };
  }
  async review(dto: ReviewDayDto, user: RequestUser) {
    this.reviewAccess(user);
    const date = dto.date.slice(0, 10);
    if (dto.date !== date || date > localDay())
      throw new BadRequestException(
        'Можно проверить только прошедший или текущий день',
      );
    const person = await this.personAccess(dto.personId, user);
    await this.timesheet.assertMonthOpen(new Date(date), person.departmentId);
    const report = await this.reviews(
      date.slice(0, 7),
      person.departmentId || undefined,
      user,
    );
    const day = report.days.find(
      (day) => day.personId === dto.personId && day.date === date,
    );
    if (!day || day.hash !== dto.hash)
      throw new BadRequestException(
        'Проходы или часы изменились. Обновите день перед проверкой',
      );
    if (day.status === 'in_progress')
      throw new BadRequestException(
        'Рабочий день продолжается; дождитесь завершения',
      );
    if (
      dto.hours !== undefined &&
      dto.hours > (day.plan?.isWorking ? day.plan.creditHours : 7)
    )
      throw new BadRequestException('Часы превышают норму выбранного дня');
    return this.db.$transaction(async (tx) => {
      const dateValue = new Date(date + 'T00:00:00Z');
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + date.slice(0, 7)}))`;
      const records = canonicalRecords(
        await tx.timesheetRecord.findMany({
          where: { personId: dto.personId, date: dateValue },
        }),
      );
      const record = records[0];
      if (attendanceFingerprint(day, record) !== dto.hash)
        throw new BadRequestException('Запись изменилась. Обновите страницу');
      if (dto.hours !== undefined) {
        if (record)
          await tx.timesheetRecord.update({
            where: { id: record.id },
            data: { hours: dto.hours, source: 'manual' },
          });
        else
          await tx.timesheetRecord.create({
            data: {
              personId: dto.personId,
              departmentId: person.departmentId,
              date: dateValue,
              hours: dto.hours,
              source: 'manual',
              type: 'work',
              comment: dto.reason.trim(),
            },
          });
      }
      const saved = canonicalRecords(
        await tx.timesheetRecord.findMany({
          where: { personId: dto.personId, date: dateValue },
        }),
      )[0];
      const result = await tx.timesheetReview.upsert({
        where: { personId_date: { personId: dto.personId, date: dateValue } },
        create: {
          personId: dto.personId,
          date: dateValue,
          hash: attendanceFingerprint(day, saved),
          reason: dto.reason.trim(),
          reviewedBy: user.userId,
        },
        update: {
          hash: attendanceFingerprint(day, saved),
          reason: dto.reason.trim(),
          reviewedBy: user.userId,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Проверка табеля',
          object: person.name + ' · ' + date,
          action:
            dto.reason.trim() +
            (dto.hours !== undefined
              ? `; часы: ${record?.hours ?? 'не заданы'} → ${dto.hours}`
              : ''),
          departmentId: person.departmentId,
        },
      });
      return result;
    });
  }
  async closures(user: RequestUser) {
    const scope = await this.scope(user);
    if (scope.personId) return [];
    const closures = await this.db.timesheetClosure.findMany({
      where: scope.departmentIds
        ? { departmentId: { in: [...scope.departmentIds] } }
        : scope.departmentId
          ? {
              OR: [
                { departmentId: scope.departmentId },
                { departmentId: null },
              ],
            }
          : {},
      include: {
        versions: {
          select: {
            revision: true,
            hash: true,
            reason: true,
            actorId: true,
            createdAt: true,
          },
          orderBy: { revision: 'desc' },
        },
      },
      orderBy: { closedAt: 'desc' },
    });
    const users = await this.db.user.findMany({
      where: { id: { in: [...new Set(closures.map((c) => c.closedBy))] } },
      select: { id: true, name: true },
    });
    return closures.map((c) => ({
      ...c,
      ...(scope.departmentId && !c.departmentId
        ? {
            snapshot: {
              summary: { year: c.year, month: c.month, organizations: [] },
              attendance: [],
            },
          }
        : {}),
      closedByName:
        users.find((u) => u.id === c.closedBy)?.name || 'Ответственный',
    }));
  }
  async closureVersion(key: string, revision: number, user: RequestUser) {
    const scope = await this.scope(user);
    const closure = await this.db.timesheetClosure.findUnique({
      where: { key },
    });
    if (
      !closure ||
      scope.personId ||
      (scope.departmentIds &&
        closure?.departmentId &&
        !scope.departmentIds.includes(closure.departmentId)) ||
      (!scope.departmentIds &&
        scope.departmentId &&
        closure.departmentId &&
        closure.departmentId !== scope.departmentId)
    )
      throw new ForbiddenException('Нет доступа к закрытому табелю');
    if (!Number.isInteger(revision) || revision < 1)
      throw new BadRequestException('Некорректная версия');
    const version = await this.db.timesheetClosureVersion.findUnique({
      where: { closureKey_revision: { closureKey: key, revision } },
    });
    if (!version) throw new BadRequestException('Версия не найдена');
    // A scoped manager must not receive a global snapshot of other departments.
    if (scope.departmentId && !closure.departmentId)
      throw new ForbiddenException(
        'Глобальная версия доступна только ответственным за весь табель',
      );
    const actor = await this.db.user.findUnique({
      where: { id: version.actorId },
      select: { name: true },
    });
    return {
      ...closure,
      ...version,
      key,
      closedAt: version.createdAt,
      closedByName: actor?.name || 'Ответственный',
    };
  }
  async close(dto: CloseMonthDto, user: RequestUser) {
    this.reviewAccess(user);
    const scope = await this.scope(user);
    if (
      scope.departmentIds &&
      (!dto.departmentId || !scope.departmentIds.includes(dto.departmentId))
    )
      throw new ForbiddenException('Выберите своё подразделение');
    const month = `${dto.year}-${String(dto.month).padStart(2, '0')}`;
    if (month >= localDay().slice(0, 7))
      throw new BadRequestException('Закрыть можно только завершившийся месяц');
    const key = month + ':' + (dto.departmentId || 'all');
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + month}))`;
        const existing = await tx.timesheetClosure.findUnique({
          where: { key },
        });
        if (existing?.status === 'closed')
          throw new BadRequestException('Месяц уже закрыт');
        const overlapping = await tx.timesheetClosure.findFirst({
          where: {
            year: dto.year,
            month: dto.month,
            status: 'closed',
            ...(dto.departmentId ? { departmentId: null } : {}),
          },
        });
        if (overlapping)
          throw new BadRequestException(
            'Есть закрытый табель в пересекающейся области. Откройте его корректировку',
          );
        const report = await this.reviews(month, dto.departmentId, user);
        if (!report.days.length)
          throw new BadRequestException('Нет данных для закрытия');
        const pending = report.days.filter(
          (day) =>
            (day.needsReview && !day.reviewed) || day.status === 'in_progress',
        );
        if (pending.length)
          throw new BadRequestException(
            `Сначала проверьте спорные дни: ${pending.length}`,
          );
        const summary = await this.timesheet.getSummary({
          year: dto.year,
          month: dto.month,
          departmentId: dto.departmentId,
        });
        const snapshot = JSON.parse(
          JSON.stringify({
            summary,
            attendance: report.days,
            confirmedBy: user.userId,
          }),
        ) as Prisma.InputJsonValue;
        const hash = fingerprint(snapshot),
          revision = existing ? existing.revision + 1 : 1;
        const result = await tx.timesheetClosure.upsert({
          where: { key },
          create: {
            ...dto,
            key,
            snapshot,
            hash,
            revision,
            closedBy: user.userId,
          },
          update: {
            status: 'closed',
            snapshot,
            hash,
            revision,
            closedBy: user.userId,
            closedAt: new Date(),
          },
        });
        await tx.timesheetClosureVersion.create({
          data: {
            closureKey: key,
            revision,
            snapshot,
            hash,
            reason: 'Закрытие месяца',
            actorId: user.userId,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: user.userId,
            role: user.role,
            type: 'Закрытие табеля',
            object: key,
            action: `Подтверждена версия ${revision}; SHA-256 ${hash}`,
            departmentId: dto.departmentId,
          },
        });
        return result;
      },
      { timeout: 30000 },
    );
  }
  async reopen(key: string, reason: string, user: RequestUser) {
    this.reviewAccess(user);
    const scope = await this.scope(user);
    const closure = await this.db.timesheetClosure.findUnique({
      where: { key },
    });
    if (
      !closure ||
      (scope.departmentIds &&
        (!closure.departmentId ||
          !scope.departmentIds.includes(closure.departmentId))) ||
      (!scope.departmentIds &&
        scope.departmentId &&
        closure.departmentId !== scope.departmentId)
    )
      throw new ForbiddenException('Нет доступа к закрытому табелю');
    if (closure.status !== 'closed')
      throw new BadRequestException('Корректировка уже открыта');
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + key.slice(0, 7)}))`;
      const changed = await tx.timesheetClosure.updateMany({
        where: { key, status: 'closed', updatedAt: closure.updatedAt },
        data: { status: 'open' },
      });
      if (!changed.count)
        throw new BadRequestException('Состояние табеля изменилось');
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Корректировка табеля',
          object: key,
          action: reason.trim(),
          departmentId: closure.departmentId,
        },
      });
      return { key, status: 'open' };
    });
  }
  async advances(user: RequestUser, analytics = false) {
    const docs = await this.db.document.findMany({
      where: {
        AND: [
          await this.documents.accessWhere(user),
          { type: 'ADVANCE' },
          ...(analytics ? [await this.documents.analyticsWhere(user)] : []),
        ],
      },
      include: {
        person: { select: { name: true } },
        department: { select: { name: true } },
        signing: { select: { verifiedAt: true, hash: true } },
        advanceEntries: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
        attachments: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    const users = await this.db.user.findMany({
      where: {
        id: {
          in: [
            ...new Set(
              docs.flatMap((doc) => doc.advanceEntries.map((e) => e.createdBy)),
            ),
          ],
        },
      },
      select: { id: true, name: true },
    });
    return docs.map(({ advanceEntries, ...document }) => ({
      document,
      entries: advanceEntries.map((e) => ({
        ...e,
        createdByName:
          users.find((u) => u.id === e.createdBy)?.name || 'Ответственный',
      })),
      ...advanceTotals(advanceEntries),
      canManage: moneyRoles.includes(user.role),
      overdue:
        !!document.endDate &&
        document.endDate.toISOString().slice(0, 10) < localDay() &&
        advanceTotals(advanceEntries).balance > 0,
    }));
  }
  async addAdvanceEntry(id: string, dto: AdvanceEntryDto, user: RequestUser) {
    if (!moneyRoles.includes(user.role))
      throw new ForbiddenException(
        'Операции регистрирует бухгалтерия или директор',
      );
    const doc = await this.documents.findOne(id, user);
    if (
      doc.type !== 'ADVANCE' ||
      doc.status !== 'Подписан' ||
      !doc.signing?.verifiedAt
    )
      throw new BadRequestException(
        'Сначала завершите подписание аванса проверенной ЭЦП',
      );
    if (dto.kind === 'EXPENSE')
      throw new BadRequestException(
        'Подтверждайте расходы через авансовый отчёт с чеком. Ручное списание расходов запрещено.',
      );
    if (dto.date !== dto.date.slice(0, 10) || dto.date > localDay())
      throw new BadRequestException('Дата операции не может быть в будущем');
    if (
      dto.attachmentId &&
      !doc.attachments.some((a) => a.id === dto.attachmentId)
    )
      throw new BadRequestException('Вложение не относится к авансу');
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'advance:' + id}))`;
      const previous = await tx.advanceEntry.findUnique({
        where: { requestId: dto.requestId },
      });
      if (previous) {
        if (
          previous.documentId !== id ||
          previous.kind !== dto.kind ||
          Number(previous.amount) !== dto.amount ||
          previous.createdBy !== user.userId ||
          previous.note !== dto.note.trim() ||
          (previous.attachmentId || null) !== (dto.attachmentId || null) ||
          previous.date.toISOString().slice(0, 10) !== dto.date
        )
          throw new BadRequestException(
            'Идентификатор операции уже использован',
          );
        return previous;
      }
      const entries = await tx.advanceEntry.findMany({
        where: { documentId: id },
      });
      const totals = advanceTotals(entries);
      if (
        dto.kind === 'ISSUE' &&
        Math.round((totals.issued + dto.amount) * 100) >
          Math.round(Number(doc.amount || 0) * 100)
      )
        throw new BadRequestException('Выдача превышает согласованную сумму');
      if (
        dto.kind !== 'ISSUE' &&
        Math.round(dto.amount * 100) > Math.round(totals.balance * 100)
      )
        throw new BadRequestException('Операция превышает незакрытый остаток');
      const entry = await tx.advanceEntry.create({
        data: {
          ...dto,
          documentId: id,
          date: new Date(dto.date + 'T00:00:00Z'),
          note: dto.note.trim(),
          createdBy: user.userId,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Учёт авансов',
          object: doc.number || doc.id,
          action: `${dto.kind}: ${dto.amount} ₸; ${dto.note.trim()}`,
          departmentId: doc.departmentId,
        },
      });
      return entry;
    });
  }
  async rules(user: RequestUser) {
    return this.db.approvalRule.findMany({
      where: ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user.role)
        ? {}
        : { active: true },
      orderBy: [{ minAmount: 'desc' }, { createdAt: 'desc' }],
    });
  }
  async saveRule(dto: ApprovalRuleDto, user: RequestUser) {
    if (user.role !== 'DIRECTOR')
      throw new ForbiddenException('Маршруты настраивает директор');
    if (
      dto.approverIds.length !== 3 ||
      new Set(dto.approverIds).size !== dto.approverIds.length
    )
      throw new BadRequestException(
        'В маршруте должны быть три разных согласующих',
      );
    if (dto.stepDays?.length && dto.stepDays.length !== dto.approverIds.length)
      throw new BadRequestException('Задайте срок для каждого этапа');
    const people = await this.db.user.findMany({
      where: {
        isActive: true,
        role: {
          in: [
            'ADMIN',
            'DIRECTOR',
            'DEPUTY',
            'BRANCH_DIRECTOR',
            'MANAGER',
            'ACCOUNTING',
            'HR',
          ],
        },
      },
      include: { person: { select: { departmentId: true } } },
    });
    const departmentId = dto.departmentId;
    if (!departmentId)
      throw new BadRequestException(
        'Выберите отдел, для которого действует маршрут',
      );
    const finalRole =
      dto.documentType === 'LETTER'
        ? people.find((p) => p.id === dto.approverIds[1])?.role
        : finalApprovalRole(dto.documentType);
    if (!finalRole || !['HR', 'ACCOUNTING'].includes(finalRole))
      throw new BadRequestException('Второй этап — бухгалтер или кадровик');
    automaticRoute(
      departmentId,
      finalRole,
      people,
      await this.db.department.findMany({
        select: { id: true, parentId: true, organizationId: true },
      }),
      dto.approverIds,
    );
    const { id, ...values } = dto;
    const data = { ...values, name: dto.name.trim() };
    return id
      ? this.db.approvalRule.update({ where: { id }, data })
      : this.db.approvalRule.create({
          data: { ...data, createdBy: user.userId },
        });
  }

  async disableRule(id: string, user: RequestUser) {
    if (user.role !== 'DIRECTOR')
      throw new ForbiddenException('Маршруты настраивает директор');
    return this.db.approvalRule.update({
      where: { id },
      data: { active: false },
    });
  }
  async employee(id: string, user: RequestUser) {
    const person = await this.personAccess(id, user);
    const [documents, vacations, advances, tasks] = await Promise.all([
      this.documents.findAll({}, user),
      this.db.vacation.findMany({
        where: { personId: id },
        orderBy: { startDate: 'desc' },
      }),
      this.advances(user),
      this.db.globalTask.findMany({
        where: { assignments: { some: { personId: id } } },
        orderBy: { dueDate: 'asc' },
      }),
    ]);
    return {
      person,
      documents: documents.filter((doc) => doc.personId === id),
      vacations,
      advances: advances.filter((a) => a.document.personId === id),
      tasks,
    };
  }
}
