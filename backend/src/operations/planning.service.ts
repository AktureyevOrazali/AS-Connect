import { personalTaskScope } from '../global-tasks/task-scope';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { OperationsService } from './operations.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import {
  CalendarEventDto,
  UpdateCalendarEventDto,
  ScheduleDto,
  ExpenseDto,
  ExpenseDecisionDto,
  ExpenseSigningPayloadDto,
  SignExpenseDto,
  TestSignExpenseDto,
} from './planning.dto';
import { SignatureVerifierService } from '../documents/signature-verifier.service';
import { creditedHours } from '../timesheet/timesheet-credit.util';
import { timeMinutes } from '../timesheet/attendance.util';
import { getKazakhstanHolidays } from '../timesheet/timesheet-holidays.util';
import { advanceTotals, fingerprint, localDay } from './operations.util';
import {
  Prisma,
  type AdvanceExpense,
  type CalendarEvent,
} from '@prisma/client';
import { readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { uploadsRoot } from '../common/paths';
import { confirmedAbsences } from '../timesheet/confirmed-absence.util';
import { approvalMetricRows } from './approval-metrics';
import {
  testWorkflowAccount,
  testWorkflowOrganization,
} from '../auth/test-workflow';
import { testSignatureSerial } from '../documents/test-signature';
const finance = ['ADMIN', 'DIRECTOR', 'DEPUTY', 'ACCOUNTING'];
type StoredReceipt = ExpenseDto['files'][number] & {
  sha256: string;
  size: number;
};

function calendarDay(value: string | undefined) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < '1900-01-01' ||
    value > '2100-12-31'
  )
    throw new BadRequestException('Укажите дату календаря');
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value)
    throw new BadRequestException('Укажите действительную дату');
  return date;
}

function calendarEventData({
  title,
  day,
  startMinute,
  endMinute,
}: CalendarEventDto) {
  if (!title.trim() || endMinute - startMinute < 15)
    throw new BadRequestException(
      'Укажите название и интервал не короче 15 минут',
    );
  if (startMinute % 15 || endMinute % 15)
    throw new BadRequestException('Укажите время с шагом 15 минут');
  return { title: title.trim(), day: calendarDay(day), startMinute, endMinute };
}

const calendarMinuteMs = 60_000;
const calendarDayMs = 86_400_000;

function eventTime(day: Date, minute: number) {
  return day.getTime() + minute * calendarMinuteMs;
}

function shiftedCalendarEvent(event: CalendarEvent, shift: number) {
  const start = eventTime(event.day, event.startMinute) + shift;
  const day = new Date(Math.floor(start / calendarDayMs) * calendarDayMs);
  const startMinute = (start - day.getTime()) / calendarMinuteMs;
  const endMinute = startMinute + event.endMinute - event.startMinute;
  if (endMinute > 1440)
    throw new BadRequestException(
      `Связанное событие «${event.title}» выйдет за пределы суток`,
    );
  return {
    day: calendarDay(day.toISOString().slice(0, 10)),
    startMinute,
    endMinute,
  };
}

@Injectable()
export class PlanningService {
  constructor(
    private readonly db: PrismaService,
    private readonly operations: OperationsService,
    private readonly documents: DocumentsService,
    private readonly verifier: SignatureVerifierService,
  ) {}
  calendarEvents(userId: string, week?: string, month?: string) {
    const start = calendarDay(month ? `${month}-01` : week);
    const end = new Date(start);
    if (month) end.setUTCMonth(end.getUTCMonth() + 1);
    else end.setUTCDate(end.getUTCDate() + 7);
    return this.db.calendarEvent.findMany({
      where: { userId, day: { gte: start, lt: end } },
      orderBy: [{ day: 'asc' }, { startMinute: 'asc' }, { id: 'asc' }],
    });
  }

  async calendarPredecessors(userId: string, day: string, eventId?: string) {
    const candidates = await this.db.calendarEvent.findMany({
      where: {
        userId,
        day: { lte: calendarDay(day) },
        ...(eventId ? { id: { not: eventId } } : {}),
      },
      orderBy: [{ day: 'desc' }, { endMinute: 'desc' }],
      take: 100,
    });
    if (!eventId) return candidates;
    const current = await this.db.calendarEvent.findFirst({
      where: { id: eventId, userId },
    });
    if (
      current?.predecessorId &&
      !candidates.some((event) => event.id === current.predecessorId)
    ) {
      const predecessor = await this.db.calendarEvent.findFirst({
        where: { id: current.predecessorId, userId },
      });
      if (predecessor) candidates.push(predecessor);
    }
    return candidates;
  }

  createCalendarEvent(dto: CalendarEventDto, userId: string) {
    const data = calendarEventData(dto);
    return this.calendarWrite(userId, async (tx) => {
      await this.checkCalendarPredecessor(tx, userId, dto.predecessorId, data);
      return tx.calendarEvent.create({
        data: { ...data, userId, predecessorId: dto.predecessorId },
      });
    });
  }

  updateCalendarEvent(id: string, dto: UpdateCalendarEventDto, userId: string) {
    const data = calendarEventData(dto);
    return this.calendarWrite(userId, async (tx) => {
      const current = await tx.calendarEvent.findFirst({
        where: { id, userId, revision: dto.revision },
      });
      if (!current)
        throw new ConflictException('Событие уже изменилось или было удалено');
      const predecessorId =
        dto.predecessorId === undefined
          ? current.predecessorId
          : dto.predecessorId;
      const shift =
        eventTime(data.day, data.endMinute) -
        eventTime(current.day, current.endMinute);
      const followers =
        shift || predecessorId !== current.predecessorId
          ? await this.calendarFollowers(tx, userId, id)
          : [];
      if (
        predecessorId === id ||
        followers.some((event) => event.id === predecessorId)
      )
        throw new BadRequestException(
          'Событие не может зависеть от себя или своих последующих событий',
        );
      await this.checkCalendarPredecessor(tx, userId, predecessorId, data);

      const shiftedEvents = shift ? followers : [];
      if (dto.expectedFollowers) {
        const expected = new Map(
          dto.expectedFollowers.map((event) => [event.id, event.revision]),
        );
        if (
          expected.size !== shiftedEvents.length ||
          shiftedEvents.some(
            (event) => expected.get(event.id) !== event.revision,
          )
        )
          throw new ConflictException(
            'Цепочка событий изменилась, отменить сдвиг уже нельзя',
          );
      }
      const updates = shiftedEvents.map((event) => ({
        id: event.id,
        time: shiftedCalendarEvent(event, shift),
      }));
      const saved = await tx.calendarEvent.update({
        where: { id },
        data: { ...data, predecessorId, revision: { increment: 1 } },
      });
      const shifted: CalendarEvent[] = [];
      for (const update of updates) {
        shifted.push(
          await tx.calendarEvent.update({
            where: { id: update.id },
            data: { ...update.time, revision: { increment: 1 } },
          }),
        );
      }
      return { event: saved, shifted };
    });
  }

  deleteCalendarEvent(id: string, revision: number, userId: string) {
    return this.calendarWrite(userId, async (tx) => {
      const follower = await tx.calendarEvent.findFirst({
        where: { userId, predecessorId: id },
        select: { id: true },
      });
      if (follower)
        throw new ConflictException(
          'Сначала снимите связь у следующих событий',
        );
      const { count } = await tx.calendarEvent.deleteMany({
        where: { id, userId, revision },
      });
      if (!count)
        throw new ConflictException('Событие уже изменилось или было удалено');
    });
  }

  private calendarWrite<T>(
    userId: string,
    write: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return this.db.$transaction(async (tx) => {
      // Serialize linked changes for this calendar without locking other users' events.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      return write(tx);
    });
  }

  private async checkCalendarPredecessor(
    tx: Prisma.TransactionClient,
    userId: string,
    predecessorId: string | null | undefined,
    event: Pick<CalendarEvent, 'day' | 'startMinute'>,
  ) {
    if (!predecessorId) return;
    const predecessor = await tx.calendarEvent.findFirst({
      where: { id: predecessorId, userId },
    });
    if (!predecessor)
      throw new BadRequestException('Предыдущее событие недоступно');
    if (
      eventTime(event.day, event.startMinute) <
      eventTime(predecessor.day, predecessor.endMinute)
    )
      throw new BadRequestException(
        `Событие должно начаться после окончания «${predecessor.title}»`,
      );
  }

  private async calendarFollowers(
    tx: Prisma.TransactionClient,
    userId: string,
    rootId: string,
  ) {
    const linked = await tx.calendarEvent.findMany({
      where: { userId, predecessorId: { not: null } },
    });
    const byPredecessor = new Map<string, CalendarEvent[]>();
    for (const event of linked) {
      const siblings = byPredecessor.get(event.predecessorId!);
      if (siblings) siblings.push(event);
      else byPredecessor.set(event.predecessorId!, [event]);
    }
    const followers = [...(byPredecessor.get(rootId) ?? [])];
    for (const event of followers)
      followers.push(...(byPredecessor.get(event.id) ?? []));
    return followers;
  }

  async myCalendar(month: string, user: RequestUser) {
    // A personal view always uses the employee link, even for company leaders.
    const schedule = await this.schedules(month, { ...user, role: 'NONE' });
    const start = new Date(`${month}-01T00:00:00Z`);
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
    );
    const tasks = await this.db.globalTask.findMany({
      where: {
        ...personalTaskScope(user),
        dueDate: { gte: start, lt: end },
      },
      select: {
        id: true,
        title: true,
        status: true,
        dueDate: true,
        assignments: {
          where: { personId: user.personId || '__unlinked__' },
          select: { status: true },
        },
      },
      orderBy: { dueDate: 'asc' },
    });
    return {
      ...schedule,
      tasks: tasks.map(({ assignments, ...task }) => ({
        ...task,
        status: assignments[0]?.status || task.status,
      })),
    };
  }
  async schedules(month: string, user: RequestUser) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month || ''))
      throw new BadRequestException('Укажите месяц YYYY-MM');
    const scope = await this.operations.scope(user);
    const people = await this.db.person.findMany({
      where: {
        status: { not: 'fired' },
        OR: [
          { departmentId: null },
          { department: { name: { notIn: ['Арендаторы'] } } },
        ],
        ...(scope.personId ? { id: scope.personId } : {}),
        ...(scope.departmentIds
          ? { departmentId: { in: [...scope.departmentIds] } }
          : scope.departmentId
            ? { departmentId: scope.departmentId }
            : {}),
      },
      select: {
        id: true,
        name: true,
        departmentId: true,
        department: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });
    const start = new Date(month + '-01'),
      end = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
      );
    const plans = await this.db.employeeSchedule.findMany({
      where: {
        personId: { in: people.map((p) => p.id) },
        date: { gte: start, lt: end },
      },
      orderBy: [{ date: 'asc' }],
    });
    const settings = await this.db.timesheetSettings.findMany({
      where: { year: start.getUTCFullYear(), month: start.getUTCMonth() + 1 },
    });
    const weekdays = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const calendar = people.flatMap((person) => {
      const setting =
        settings.find((s) => s.departmentId === person.departmentId) ||
        settings.find((s) => !s.departmentId);
      const holidays =
        (setting?.holidays as { date: string }[] | undefined) ||
        getKazakhstanHolidays(start.getUTCFullYear());
      const schedule = setting?.schedule as
        Record<string, { isWorking?: boolean }> | undefined;
      return Array.from(
        { length: Math.round((end.getTime() - start.getTime()) / 86400000) },
        (_, i) => {
          const day = new Date(start.getTime() + i * 86400000),
            date = day.toISOString().slice(0, 10),
            weekday = day.getUTCDay();
          return {
            personId: person.id,
            date,
            isWorking:
              !holidays.some((h) => h.date === date) &&
              (schedule?.[weekdays[weekday]]?.isWorking ??
                (weekday !== 0 && weekday !== 6)),
          };
        },
      );
    });
    return {
      people,
      plans,
      calendar,
      absences: [
        ...(await confirmedAbsences(
          this.db,
          people.map((p) => p.id),
          start,
          end,
        )),
      ].map(([key, kind]) => ({
        personId: key.split('#')[0],
        date: key.split('#')[1],
        kind,
      })),
      canManage: [
        'DIRECTOR',
        'DEPUTY',
        'HR',
        'MANAGER',
        'BRANCH_DIRECTOR',
      ].includes(user.role),
    };
  }
  async saveSchedule(dto: ScheduleDto, user: RequestUser) {
    this.operations.reviewAccess(user);
    const person = await this.operations.personAccess(dto.personId, user);
    const from = new Date(dto.from),
      to = new Date(dto.to),
      count = (to.getTime() - from.getTime()) / 86400000 + 1;
    if (
      dto.from.length !== 10 ||
      dto.to.length !== 10 ||
      count < 1 ||
      count > 366
    )
      throw new BadRequestException('Период должен содержать от 1 до 366 дней');
    const a = timeMinutes(dto.workStart)!,
      b = timeMinutes(dto.workEnd)!,
      l = timeMinutes(dto.lunchStart)!,
      r = timeMinutes(dto.lunchEnd)!;
    if (
      b <= a ||
      l < a ||
      r > b ||
      r < l ||
      dto.creditHours > (b - a - (r - l)) / 60
    )
      throw new BadRequestException(
        'Проверьте дневной график, обед и норму часов; смены через полночь пока не поддерживаются',
      );
    const holidays = new Set(
      [from.getUTCFullYear(), to.getUTCFullYear()].flatMap((y) =>
        getKazakhstanHolidays(y).map((h) => h.date),
      ),
    );
    const dates = Array.from(
      { length: count },
      (_, i) => new Date(from.getTime() + i * 86400000),
    );
    return this.db.$transaction(
      async (tx) => {
        for (const month of [
          ...new Set(dates.map((d) => d.toISOString().slice(0, 7))),
        ].sort())
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'timesheet:' + month}))`;
        const before = await tx.employeeSchedule.findMany({
          where: { personId: person.id, date: { gte: from, lte: to } },
        });
        for (const date of dates) {
          const isWorking =
            dto.weekdays.includes(date.getUTCDay()) &&
            (dto.workOnHolidays ||
              !holidays.has(date.toISOString().slice(0, 10)));
          const data = {
            isWorking,
            workStart: dto.workStart,
            workEnd: dto.workEnd,
            lunchStart: dto.lunchStart,
            lunchEnd: dto.lunchEnd,
            creditHours: isWorking ? dto.creditHours : 0,
            reason: dto.reason.trim(),
            createdBy: user.userId,
          };
          await tx.employeeSchedule.upsert({
            where: { personId_date: { personId: person.id, date } },
            create: { ...data, personId: person.id, date },
            update: data,
          });
          // Preserve manual decisions and incomplete automatic days.
          const records = await tx.timesheetRecord.findMany({
            where: {
              personId: person.id,
              date,
              source: 'hikcentral',
              hours: { not: null },
            },
          });
          for (const record of records) {
            const hours = creditedHours(record.arrival, record.departure, data);
            if (hours !== undefined)
              await tx.timesheetRecord.update({
                where: { id: record.id },
                data: { hours },
              });
          }
        }
        await tx.auditLog.create({
          data: {
            userId: user.userId,
            role: user.role,
            type: 'График сотрудника',
            object: person.name,
            departmentId: person.departmentId,
            action: JSON.stringify({
              reason: dto.reason.trim(),
              from: dto.from,
              to: dto.to,
              before,
              after: dto,
            }),
          },
        });
        return { count };
      },
      { timeout: 30000 },
    );
  }
  async metrics(user: RequestUser) {
    const docs = await this.documents.findAll({ analytics: true }, user),
      now = Date.now();
    const rows = docs.flatMap((doc) =>
      approvalMetricRows(
        doc.signatures,
        doc.approvalSteps,
        doc.status,
        doc.approverId,
        now,
      ).map((step) => ({
        documentId: doc.id,
        subject: doc.subject || doc.number || 'Документ',
        documentType: doc.type,
        documentData: doc.data,
        department: doc.department.name,
        userId: step.userId,
        name: step.user.name,
        position: step.position,
        attempt: step.attempt,
        state: step.state,
        startedAt: step.startedAt,
        dueAt: step.dueAt,
        signedAt: step.signedAt,
        endedAt: step.endedAt,
        elapsedHours: step.elapsedHours,
        overdue: step.overdue,
        current: step.current,
      })),
    );
    return { rows, checkedAt: new Date() };
  }
  private async receiptFiles(files: ExpenseDto['files']) {
    return Promise.all(
      files.map(async (file) => {
        if (
          basename(file.fileName) !== file.fileName ||
          file.fileName.includes('\\') ||
          file.path !== '/uploads/' + file.fileName ||
          !['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(
            extname(file.fileName).toLowerCase(),
          )
        )
          throw new BadRequestException(
            'Чек должен быть изображением или PDF из загрузки портала',
          );
        let bytes: Buffer;
        try {
          bytes = await readFile(join(uploadsRoot, file.fileName));
        } catch {
          throw new BadRequestException('Файл чека недоступен');
        }
        if (!bytes.length || bytes.length > 20 * 1024 * 1024)
          throw new BadRequestException('Некорректный размер чека');
        const extension = extname(file.fileName).toLowerCase();
        const valid =
          extension === '.pdf'
            ? bytes.subarray(0, 5).toString() === '%PDF-'
            : extension === '.png'
              ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
              : extension === '.webp'
                ? bytes.subarray(0, 4).toString() === 'RIFF' &&
                  bytes.subarray(8, 12).toString() === 'WEBP'
                : bytes[0] === 0xff && bytes[1] === 0xd8;
        if (!valid)
          throw new BadRequestException(
            'Содержание файла не соответствует формату чека',
          );
        return {
          ...file,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          size: bytes.length,
        };
      }),
    );
  }
  async expenses(id: string, user: RequestUser) {
    const doc = await this.documents.findOne(id, user);
    if (doc.type !== 'ADVANCE')
      throw new BadRequestException('Документ не является авансом');
    const account = await this.db.user.findUnique({
      where: { id: user.userId },
      select: { personId: true },
    });
    const items = await this.db.advanceExpense.findMany({
      where: { documentId: id },
      include: {
        signature: {
          select: { signerName: true, verifiedAt: true, serialNumber: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    const users = await this.db.user.findMany({
      where: {
        id: {
          in: [
            ...new Set(
              items.flatMap((e) =>
                [e.claimantId, e.reviewedBy].filter((s): s is string => !!s),
              ),
            ),
          ],
        },
      },
      select: { id: true, name: true },
    });
    return {
      items: items.map((e) => ({
        ...e,
        signature: e.signature && {
          signerName: e.signature.signerName,
          verifiedAt: e.signature.verifiedAt,
          simulated: e.signature.serialNumber === testSignatureSerial,
        },
        claimantName: users.find((u) => u.id === e.claimantId)?.name,
        reviewerName: users.find((u) => u.id === e.reviewedBy)?.name,
      })),
      canSubmit:
        doc.status === 'Подписан' &&
        !!doc.signing?.verifiedAt &&
        (doc.authorId === user.userId ||
          account?.personId === doc.personId ||
          finance.includes(user.role)),
      canReview: finance.includes(user.role),
      canSign:
        user.role === 'ACCOUNTING' &&
        doc.status === 'Подписан' &&
        !!doc.signing?.verifiedAt,
      testSigningAvailable:
        doc.signing?.serialNumber === testSignatureSerial &&
        (await this.canTestSignExpense(this.db, id, doc.authorId, user)),
    };
  }
  async submitExpense(id: string, dto: ExpenseDto, user: RequestUser) {
    if (!(await this.expenses(id, user)).canSubmit)
      throw new ForbiddenException(
        'Расходы подаёт сотрудник по окончательно подписанному авансу',
      );
    if (dto.date.length !== 10 || dto.date > localDay())
      throw new BadRequestException('Дата расхода не может быть в будущем');
    const files = await this.receiptFiles(dto.files);
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'expense:' + dto.requestId}))`;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'advance:' + id}))`;
      const previous = await tx.advanceExpense.findUnique({
        where: { requestId: dto.requestId },
      });
      const data = {
        documentId: id,
        amount: dto.amount,
        date: new Date(dto.date),
        category: dto.category,
        note: dto.note.trim(),
        files: files as Prisma.InputJsonValue,
        claimantId: user.userId,
        requestId: dto.requestId,
      };
      if (previous) {
        if (
          previous.documentId !== id ||
          previous.claimantId !== user.userId ||
          Number(previous.amount) !== dto.amount ||
          previous.date.toISOString().slice(0, 10) !== dto.date ||
          previous.note !== data.note ||
          previous.category !== dto.category ||
          fingerprint(previous.files) !== fingerprint(files)
        )
          throw new BadRequestException(
            'Идентификатор расхода уже использован',
          );
        return previous;
      }
      const existing = await tx.advanceExpense.findMany({
        where: { documentId: id, state: { in: ['pending', 'accepted'] } },
      });
      if (
        existing.some((e) =>
          (e.files as unknown as { sha256: string }[]).some((f) =>
            files.some((file) => file.sha256 === f.sha256),
          ),
        )
      )
        throw new BadRequestException(
          'Этот чек уже приложен к поданному или принятому расходу аванса',
        );
      const entry = await tx.advanceExpense.create({ data });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Авансовый отчёт',
          object: id,
          action: `Подан расход ${entry.id}: ${dto.amount} ₸`,
        },
      });
      return entry;
    });
  }
  private async expenseForReview(id: string, user: RequestUser) {
    const expense = await this.db.advanceExpense.findUnique({ where: { id } });
    if (!expense) throw new NotFoundException('Расход не найден');
    const doc = await this.documents.findOne(expense.documentId, user);
    if (doc.type !== 'ADVANCE')
      throw new BadRequestException('Документ не является авансом');
    return { expense, doc };
  }

  private async pendingExpenseForSigning(id: string, user: RequestUser) {
    if (user.role !== 'ACCOUNTING')
      throw new ForbiddenException('Авансовый отчёт подписывает бухгалтерия');
    const { expense, doc } = await this.expenseForReview(id, user);
    if (expense.state !== 'pending')
      throw new BadRequestException('Расход уже рассмотрен');
    if (doc.status !== 'Подписан' || !doc.signing?.verifiedAt)
      throw new BadRequestException(
        'Аванс должен быть подписан проверенной ЭЦП',
      );
    return { expense, doc, advanceHash: doc.signing.hash };
  }

  private reasonForReview(reason: string) {
    const text = reason.trim();
    if (text.length < 5)
      throw new BadRequestException(
        'Укажите основание решения (от 5 символов)',
      );
    return text;
  }

  private storedReceipts(expense: AdvanceExpense) {
    const files = expense.files as unknown as StoredReceipt[];
    if (!Array.isArray(files) || !files.length)
      throw new BadRequestException('В авансовом отчёте нет чеков');
    return files;
  }

  private async verifyReceipts(expense: AdvanceExpense) {
    const files = this.storedReceipts(expense);
    const actual = await this.receiptFiles(
      files.map(({ originalName, fileName, path }) => ({
        originalName,
        fileName,
        path,
      })),
    );
    if (
      files.some(
        (file, index) =>
          file.sha256 !== actual[index].sha256 ||
          file.size !== actual[index].size,
      )
    )
      throw new BadRequestException('Файл чека изменился после подачи');
  }

  private expenseSnapshot(
    expense: AdvanceExpense,
    advanceHash: string,
    reason: string,
    accountantId: string,
  ) {
    const content = JSON.stringify(
      {
        version: 1,
        documentType: 'ADVANCE_EXPENSE_REPORT',
        reportId: expense.id,
        advanceId: expense.documentId,
        advanceHash,
        claimantId: expense.claimantId,
        amount: expense.amount.toFixed(2),
        currency: 'KZT',
        date: expense.date.toISOString().slice(0, 10),
        category: expense.category,
        note: expense.note,
        receipts: this.storedReceipts(expense).map(
          ({ originalName, fileName, sha256, size }) => ({
            originalName,
            fileName,
            sha256,
            size,
          }),
        ),
        decision: 'accepted',
        reason,
        accountantId,
      },
      null,
      2,
    );
    return {
      content,
      hash: createHash('sha256').update(content).digest('hex'),
    };
  }

  private async accountantIin(
    db: Pick<Prisma.TransactionClient, 'user'>,
    userId: string,
  ) {
    const account = await db.user.findUnique({
      where: { id: userId },
      select: { role: true, isActive: true, person: { select: { iin: true } } },
    });
    if (!account?.isActive || account.role !== 'ACCOUNTING')
      throw new ForbiddenException('Учётная запись бухгалтера недоступна');
    const iin = account.person?.iin?.trim();
    if (!iin || !/^\d{12}$/.test(iin))
      throw new BadRequestException(
        'Для подписи привяжите учётную запись бухгалтера к карточке сотрудника с корректным ИИН',
      );
    return iin;
  }

  async expenseSigningPayload(
    id: string,
    dto: ExpenseSigningPayloadDto,
    user: RequestUser,
  ) {
    const { expense, doc, advanceHash } = await this.pendingExpenseForSigning(
      id,
      user,
    );
    const reason = this.reasonForReview(dto.reason);
    await this.accountantIin(this.db, user.userId);
    await this.verifyReceipts(expense);
    const snapshot = this.expenseSnapshot(
      expense,
      advanceHash,
      reason,
      user.userId,
    );
    return {
      content: Buffer.from(snapshot.content).toString('base64'),
      hash: snapshot.hash,
      testSigningAvailable:
        doc.signing?.serialNumber === testSignatureSerial &&
        (await this.canTestSignExpense(
          this.db,
          doc.id,
          expense.claimantId,
          user,
        )),
    };
  }

  private async canTestSignExpense(
    db: Pick<Prisma.TransactionClient, 'document' | 'user'>,
    documentId: string,
    claimantId: string,
    user: RequestUser,
  ) {
    const organizationId = testWorkflowOrganization();
    if (!organizationId || user.role !== 'ACCOUNTING') return false;
    const account = testWorkflowAccount(organizationId);
    const [document, accountant] = await Promise.all([
      db.document.count({
        where: {
          id: documentId,
          department: { organizationId },
          author: { ...account, id: claimantId },
          signing: { serialNumber: testSignatureSerial },
          approvalSteps: { every: { user: account } },
        },
      }),
      db.user.count({
        where: { ...account, id: user.userId, role: 'ACCOUNTING' },
      }),
    ]);
    return document === 1 && accountant === 1;
  }

  signExpense(id: string, dto: SignExpenseDto, user: RequestUser) {
    return this.postSignedExpense(id, dto, user, dto.cms);
  }

  testSignExpense(id: string, dto: TestSignExpenseDto, user: RequestUser) {
    return this.postSignedExpense(id, dto, user);
  }

  private async postSignedExpense(
    id: string,
    dto: TestSignExpenseDto,
    user: RequestUser,
    cms?: string,
  ) {
    const { expense, advanceHash } = await this.pendingExpenseForSigning(
      id,
      user,
    );
    const reason = this.reasonForReview(dto.reason);
    if (
      cms === undefined &&
      !(await this.canTestSignExpense(
        this.db,
        expense.documentId,
        expense.claimantId,
        user,
      ))
    )
      throw new ForbiddenException(
        'Тестовая подпись доступна только для учебного авансового отчёта',
      );
    const snapshot = this.expenseSnapshot(
      expense,
      advanceHash,
      reason,
      user.userId,
    );
    if (snapshot.hash !== dto.hash)
      throw new BadRequestException(
        'Версия авансового отчёта изменилась. Подпишите его заново.',
      );
    const iin = await this.accountantIin(this.db, user.userId);
    await this.verifyReceipts(expense);
    const verified =
      cms === undefined
        ? { signerName: user.email, serialNumber: testSignatureSerial }
        : await this.verifier.verify(cms, snapshot.content, iin);
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'advance:' + expense.documentId}))`;
      const current = await tx.advanceExpense.findUnique({ where: { id } });
      if (!current || current.state !== 'pending')
        throw new BadRequestException('Расход уже рассмотрен');
      const advance = await tx.document.findUnique({
        where: { id: current.documentId },
        select: {
          status: true,
          type: true,
          departmentId: true,
          signing: { select: { hash: true, verifiedAt: true } },
        },
      });
      if (
        advance?.type !== 'ADVANCE' ||
        advance.status !== 'Подписан' ||
        !advance.signing?.verifiedAt ||
        advance.signing.hash !== advanceHash ||
        this.expenseSnapshot(current, advanceHash, reason, user.userId).hash !==
          snapshot.hash
      )
        throw new BadRequestException(
          'Версия авансового отчёта изменилась. Подпишите его заново.',
        );
      if ((await this.accountantIin(tx, user.userId)) !== iin)
        throw new ForbiddenException(
          'Данные бухгалтера изменились во время проверки подписи',
        );
      if (
        cms === undefined &&
        !(await this.canTestSignExpense(
          tx,
          current.documentId,
          current.claimantId,
          user,
        ))
      )
        throw new ForbiddenException(
          'Тестовая подпись доступна только для учебного авансового отчёта',
        );
      await this.verifyReceipts(current);
      const totals = advanceTotals(
        await tx.advanceEntry.findMany({
          where: { documentId: current.documentId },
        }),
      );
      if (
        Math.round(Number(current.amount) * 100) >
        Math.round(totals.balance * 100)
      )
        throw new BadRequestException(
          'Расход превышает фактический остаток аванса',
        );
      const entry = await tx.advanceEntry.create({
        data: {
          documentId: current.documentId,
          kind: 'EXPENSE',
          amount: current.amount,
          date: current.date,
          note: `${current.note}; проверка: ${reason}`,
          createdBy: user.userId,
          requestId: current.id,
        },
      });
      const verifiedAt = new Date();
      const result = await tx.advanceExpense.update({
        where: { id },
        data: {
          state: 'accepted',
          reason,
          reviewedBy: user.userId,
          reviewedAt: verifiedAt,
          entryId: entry.id,
        },
      });
      await tx.advanceExpenseSignature.create({
        data: {
          expenseId: id,
          ...snapshot,
          cms: cms ?? '',
          ...verified,
          verifiedAt,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Авансовый отчёт',
          object: current.documentId,
          action: `${cms === undefined ? 'Учебная подпись, расход проведён' : 'Подписан ЭЦП и проведён'}: ${id}; SHA-256: ${snapshot.hash}`,
          departmentId: advance.departmentId,
        },
      });
      return result;
    });
  }

  async expenseSignature(id: string, user: RequestUser) {
    await this.expenseForReview(id, user);
    const signature = await this.db.advanceExpenseSignature.findUnique({
      where: { expenseId: id },
    });
    if (!signature)
      throw new NotFoundException('Подпись авансового отчёта не найдена');
    return {
      ...signature,
      content: Buffer.from(signature.content).toString('base64'),
    };
  }

  async decideExpense(id: string, dto: ExpenseDecisionDto, user: RequestUser) {
    if (!finance.includes(user.role))
      throw new ForbiddenException('Расход проверяет бухгалтерия');
    if (dto.state !== 'rejected') {
      throw new BadRequestException(
        'Для проведения расхода подпишите авансовый отчёт ЭЦП.',
      );
    }
    const { expense, doc } = await this.expenseForReview(id, user);
    const reason = this.reasonForReview(dto.reason);
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'advance:' + expense.documentId}))`;
      const current = await tx.advanceExpense.findUnique({ where: { id } });
      if (!current || current.state !== 'pending')
        throw new BadRequestException('Расход уже рассмотрен');
      const result = await tx.advanceExpense.update({
        where: { id },
        data: {
          state: 'rejected',
          reason,
          reviewedBy: user.userId,
          reviewedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: user.userId,
          role: user.role,
          type: 'Проверка расхода',
          object: expense.documentId,
          action: `${expense.id}: rejected; ${reason}`,
          departmentId: doc.departmentId,
        },
      });
      return result;
    });
  }
}
