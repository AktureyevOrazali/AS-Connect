import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { CreateGlobalTaskDto } from './dto/create-global-task.dto';
import { UpdateGlobalTaskDto } from './dto/update-global-task.dto';
import {
  taskStatuses,
  type TaskStatus,
  type TaskStatusDto,
} from './dto/task-status.dto';
import type {
  BoardScope,
  SaveTaskBoardDto,
  TaskColumnDto,
} from './dto/task-board.dto';
import { isUUID } from 'class-validator';
import { personalTaskScope } from './task-scope';
import { leaderDepartmentIds } from '../auth/data-scope';
import { hasPermission } from '../auth/role-policy';
import type { Prisma } from '@prisma/client';
import { decodeOriginalName } from '../common/upload-name';

export const canManageTasks = (user: RequestUser) =>
  ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user.role);

const defaultColumns = taskStatuses.map((status) => ({
  id: status,
  title: status,
  status,
}));

function aggregateAssignmentStatus(
  assignments: { status: string }[],
): TaskStatus {
  if (assignments.every((assignment) => assignment.status === 'Выполнено'))
    return 'Выполнено';
  return assignments.some((assignment) => assignment.status !== 'Назначено')
    ? 'В работе'
    : 'Назначено';
}

const subtaskDetails = {
  select: { id: true, title: true, status: true },
  orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }],
};

const assignmentDetails = {
  person: { select: { id: true, name: true } },
  subtasks: subtaskDetails,
};

const attachmentDetails = {
  select: { id: true, name: true, size: true },
  orderBy: { position: 'asc' as const },
};

const subtaskAssignment = { select: { startedAt: true, completedAt: true } };
type SubtaskParent = Prisma.GlobalTaskSubtaskGetPayload<{
  include: { assignment: typeof subtaskAssignment };
}>;

@Injectable()
export class GlobalTasksService {
  constructor(private readonly prisma: PrismaService) {}
  private scope(user: RequestUser, mine = false) {
    return canManageTasks(user) && !mine
      ? {
          OR: [
            { selfAssigned: false },
            { selfAssigned: true, creatorId: user.userId },
          ],
        }
      : personalTaskScope(user);
  }
  private include(user: RequestUser) {
    return {
      creator: { select: { id: true, name: true } },
      selfSubtasks: subtaskDetails,
      assignments: {
        where: canManageTasks(user)
          ? {}
          : { personId: user.personId || '__unlinked__' },
        include: assignmentDetails,
        orderBy: { createdAt: 'asc' as const },
      },
    };
  }
  findAll(user: RequestUser, mine = false) {
    return this.prisma.globalTask.findMany({
      where: this.scope(user, mine),
      include: this.include(user),
      orderBy: { createdAt: 'desc' },
    });
  }
  async findOne(id: string, user: RequestUser) {
    const task = await this.prisma.globalTask.findFirst({
      where: { id, ...this.scope(user) },
      include: { ...this.include(user), attachments: attachmentDetails },
    });
    if (!task) throw new NotFoundException('Задача не найдена');
    return task;
  }
  private async teamMembers(
    user: RequestUser,
    db: Pick<Prisma.TransactionClient, 'department'>,
  ): Promise<Prisma.GlobalTaskAssignmentWhereInput | null> {
    if (
      !hasPermission(user.role, 'dashboard:area') &&
      !hasPermission(user.role, 'dashboard:company')
    )
      throw new ForbiddenException('Задачи команды доступны руководителям');
    const departmentIds = await leaderDepartmentIds(user, db);
    if (departmentIds === null) return {};
    return departmentIds.length
      ? { person: { departmentId: { in: [...departmentIds] } } }
      : null;
  }
  async findTeam(user: RequestUser, id?: string) {
    const members = await this.teamMembers(user, this.prisma);
    if (!members) return [];
    const tasks = await this.prisma.globalTask.findMany({
      where: { id, selfAssigned: false, assignments: { some: members } },
      include: {
        attachments: id ? attachmentDetails : false,
        creator: { select: { id: true, name: true } },
        assignments: {
          where: members,
          include: assignmentDetails,
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return tasks
      .filter((task) => task.assignments.length > 0)
      .map((task) => {
        return {
          ...task,
          status: aggregateAssignmentStatus(task.assignments),
          owners: task.assignments
            .map((assignment) => assignment.person.name)
            .join(', '),
        };
      });
  }

  async findTeamTask(id: string, user: RequestUser) {
    const [task] = await this.findTeam(user, id);
    if (!task) throw new NotFoundException('Задача не найдена');
    return task;
  }

  async downloadAttachment(
    taskId: string,
    id: string,
    user: RequestUser,
    team: boolean,
  ) {
    let taskScope: Prisma.GlobalTaskWhereInput = this.scope(user);
    if (team) {
      const members = await this.teamMembers(user, this.prisma);
      if (!members) throw new NotFoundException('Файл не найден');
      taskScope = { selfAssigned: false, assignments: { some: members } };
    }
    const file = await this.prisma.globalTaskAttachment.findFirst({
      where: { id, taskId, task: taskScope },
      select: { name: true, content: true },
    });
    if (!file) throw new NotFoundException('Файл не найден');
    return file;
  }
  private assertBoardAccess(scope: BoardScope, user: RequestUser) {
    const allowed =
      scope === 'mine' ||
      (scope === 'team'
        ? hasPermission(user.role, 'dashboard:area') ||
          hasPermission(user.role, 'dashboard:company')
        : canManageTasks(user));
    if (!allowed) throw new ForbiddenException('Доска недоступна');
  }

  async getBoard(scope: BoardScope, user: RequestUser) {
    this.assertBoardAccess(scope, user);
    const board = await this.prisma.taskBoard.findUnique({
      where: { userId_scope: { userId: user.userId, scope } },
      include: { placements: { select: { taskId: true, columnId: true } } },
    });
    return {
      revision: board?.revision ?? 0,
      columns: board?.columns ?? defaultColumns,
      placements: Object.fromEntries(
        (board?.placements ?? []).map((item) => [item.taskId, item.columnId]),
      ),
    };
  }

  async saveBoard(scope: BoardScope, dto: SaveTaskBoardDto, user: RequestUser) {
    this.assertBoardAccess(scope, user);
    const columns = dto.columns.map(({ id, title, status, color }) => ({
      id,
      title: title.trim(),
      status,
      ...(color ? { color: color.toLowerCase() } : {}),
    }));
    const valid =
      columns.every(
        (column) =>
          column.title && (column.id === column.status || isUUID(column.id)),
      ) &&
      new Set(columns.map((column) => column.id)).size === columns.length &&
      new Set(columns.map((column) => column.title.toLocaleLowerCase('ru')))
        .size === columns.length &&
      taskStatuses.every((status) =>
        columns.some(
          (column) => column.id === status && column.status === status,
        ),
      );
    if (!valid)
      throw new BadRequestException(
        'Проверьте названия, статусы и состав столбцов',
      );
    if (dto.revision && dto.placements?.length)
      throw new BadRequestException(
        'Расположение можно импортировать при создании доски',
      );

    const key = { userId: user.userId, scope };
    await this.prisma.$transaction(async (tx) => {
      const { count } =
        dto.revision === 0
          ? await tx.taskBoard.createMany({
              data: { ...key, columns },
              skipDuplicates: true,
            })
          : await tx.taskBoard.updateMany({
              where: { ...key, revision: dto.revision },
              data: { columns, revision: { increment: 1 } },
            });
      if (!count)
        throw new ConflictException(
          'Столбцы изменились на другом устройстве. Откройте настройки заново.',
        );

      const customIds = columns
        .filter((column) => column.id !== column.status)
        .map((column) => column.id);
      await tx.taskBoardPlacement.deleteMany({
        where: { ...key, columnId: { notIn: customIds } },
      });
      const imported = (dto.placements ?? []).filter((item) =>
        customIds.includes(item.columnId),
      );
      if (!imported.length) return;

      const members =
        scope === 'team' ? await this.teamMembers(user, tx) : null;
      if (scope === 'team' && !members) return;
      const taskScope = members
        ? { selfAssigned: false, assignments: { some: members } }
        : scope === 'created'
          ? { creatorId: user.userId, selfAssigned: false }
          : this.scope(user, scope === 'mine');
      const tasks = await tx.globalTask.findMany({
        where: {
          ...taskScope,
          id: { in: imported.map((item) => item.taskId) },
        },
        select: { id: true },
      });
      const ids = new Set(tasks.map((task) => task.id));
      await tx.taskBoardPlacement.createMany({
        data: imported
          .filter((item) => ids.has(item.taskId))
          .map((item) => ({
            ...key,
            taskId: item.taskId,
            columnId: item.columnId,
          })),
        skipDuplicates: true,
      });
    });
    return this.getBoard(scope, user);
  }

  private async saveBoardMove(
    tx: Prisma.TransactionClient,
    id: string,
    dto: TaskStatusDto,
    user: RequestUser,
    scope: BoardScope,
  ) {
    if (!dto.columnId) return;
    const key = { userId: user.userId, scope };
    const [board] = await tx.$queryRaw<{ columns: TaskColumnDto[] }[]>`
      SELECT "columns" FROM "TaskBoard" WHERE "userId" = ${key.userId} AND "scope" = ${scope} FOR UPDATE
    `;
    const column = (board?.columns ?? defaultColumns).find(
      (item) => item.id === dto.columnId,
    );
    if (column?.status !== dto.status)
      throw new ConflictException(
        'Столбец изменился. Обновите доску и повторите перенос.',
      );
    const placement = { ...key, taskId: id };
    if (column.id === column.status) {
      if (board) await tx.taskBoardPlacement.deleteMany({ where: placement });
    } else {
      await tx.taskBoardPlacement.upsert({
        where: { userId_scope_taskId: placement },
        create: { ...placement, columnId: column.id },
        update: { columnId: column.id },
      });
    }
  }
  async create(
    dto: CreateGlobalTaskDto,
    user: RequestUser,
    files: Express.Multer.File[] = [],
  ) {
    if (!canManageTasks(user)) throw new ForbiddenException();
    if (files.some((file) => file.size === 0))
      throw new BadRequestException('Нельзя прикрепить пустой файл');
    const assigneeIds = dto.assigneeIds || [];
    if (dto.assignToSelf && assigneeIds.length)
      throw new BadRequestException('Выберите назначение себе или сотрудникам');
    const selfWork = (dto.selfSubtasks ?? []).map((item, position) => ({
      title: item.title.trim(),
      position,
    }));
    if (
      selfWork.length &&
      (!dto.assignToSelf || selfWork.some((item) => !item.title))
    )
      throw new BadRequestException('Укажите название каждой личной подзадачи');
    const workByPerson = new Map<
      string,
      { title: string; position: number }[]
    >();
    for (const [position, item] of (dto.subtasks ?? []).entries()) {
      const title = item.title.trim();
      if (!title || !assigneeIds.includes(item.personId) || dto.assignToSelf)
        throw new BadRequestException(
          'Укажите название подзадачи и выберите одного из исполнителей',
        );
      const work = workByPerson.get(item.personId) ?? [];
      work.push({ title, position });
      workByPerson.set(item.personId, work);
    }
    const people = dto.assignToSelf
      ? []
      : await this.prisma.person.findMany({
          where: {
            id: { in: assigneeIds },
            OR: [{ status: null }, { status: { not: 'fired' } }],
          },
          select: { id: true, name: true },
        });
    if (
      (!dto.assignToSelf && !assigneeIds.length) ||
      people.length !== assigneeIds.length ||
      !dto.title.trim() ||
      !dto.text.trim()
    )
      throw new BadRequestException(
        'Проверьте название, описание и исполнителей',
      );
    return this.prisma.globalTask.create({
      data: {
        title: dto.title.trim(),
        text: dto.text.trim(),
        priority: dto.priority,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        legacyId: dto.legacyId,
        status: 'Назначено',
        creatorId: user.userId,
        selfAssigned: dto.assignToSelf === true,
        ...(selfWork.length ? { selfSubtasks: { create: selfWork } } : {}),
        owners: people.map((p) => p.name).join(', '),
        ...(files.length && {
          attachments: {
            create: files.map((file, position) => ({
              name: decodeOriginalName(file.originalname),
              size: file.size,
              content: new Uint8Array(file.buffer),
              position,
            })),
          },
        }),
        assignments: {
          create: people.map((p) => {
            const subtasks = workByPerson.get(p.id);
            return {
              personId: p.id,
              ...(subtasks ? { subtasks: { create: subtasks } } : {}),
            };
          }),
        },
      },
      include: { ...this.include(user), attachments: attachmentDetails },
    });
  }
  async update(id: string, dto: UpdateGlobalTaskDto, user: RequestUser) {
    if (!canManageTasks(user)) throw new ForbiddenException();
    if (dto.owners !== undefined || dto.status !== undefined)
      throw new BadRequestException(
        'Исполнители и выполнение изменяются через назначения',
      );
    if (dto.title?.trim() === '')
      throw new BadRequestException('Введите название задачи');
    const scope = { id, ...this.scope(user) };
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.globalTask.updateMany({
        where: {
          ...scope,
          ...(dto.expectedUpdatedAt
            ? { updatedAt: new Date(dto.expectedUpdatedAt) }
            : {}),
        },
        data: {
          title: dto.title?.trim(),
          text: dto.text?.trim(),
          priority: dto.priority,
          legacyId: dto.legacyId,
          dueDate:
            dto.dueDate === null
              ? null
              : dto.dueDate
                ? new Date(dto.dueDate)
                : undefined,
          updatedAt: now,
        },
      });
      if (!count) {
        if (
          dto.expectedUpdatedAt &&
          (await tx.globalTask.findFirst({
            where: scope,
            select: { id: true },
          }))
        ) {
          throw new ConflictException(
            'Задача уже изменилась. Откройте редактор заново.',
          );
        }
        throw new NotFoundException('Задача не найдена');
      }
      if (dto.removeSubtaskId) {
        await this.removeSubtask(tx, id, dto.removeSubtaskId, now);
      }
      if (
        dto.assigneeIds ||
        dto.subtasks?.length ||
        dto.selfSubtasks?.length ||
        dto.assignToSelf !== undefined
      ) {
        await this.updateTaskAssignments(tx, id, dto, now);
      }
      if (dto.subtaskOrder)
        await this.reorderSubtasks(tx, id, dto.subtaskOrder);
      return tx.globalTask.findUniqueOrThrow({
        where: { id },
        include: { ...this.include(user), attachments: attachmentDetails },
      });
    });
  }

  private async reorderSubtasks(
    tx: Prisma.TransactionClient,
    taskId: string,
    { personId, subtaskIds }: NonNullable<UpdateGlobalTaskDto['subtaskOrder']>,
  ) {
    const subtasks = await tx.globalTaskSubtask.findMany({
      where: personId
        ? { assignment: { taskId, personId, task: { selfAssigned: false } } }
        : { selfTaskId: taskId, selfTask: { selfAssigned: true } },
      select: { id: true, position: true },
    });
    const positions = new Map(subtasks.map((item) => [item.id, item.position]));
    if (
      !subtasks.length ||
      subtaskIds.length !== subtasks.length ||
      new Set(subtaskIds).size !== subtasks.length ||
      subtaskIds.some((id) => !positions.has(id))
    ) {
      throw new BadRequestException(
        'Список подзадач изменился. Обновите карточку и повторите попытку.',
      );
    }
    for (const [position, id] of subtaskIds.entries()) {
      if (positions.get(id) !== position)
        await tx.globalTaskSubtask.update({
          where: { id },
          data: { position },
        });
    }
  }

  private async removeSubtask(
    tx: Prisma.TransactionClient,
    taskId: string,
    subtaskId: string,
    now: Date,
  ) {
    const subtask = await tx.globalTaskSubtask.findFirst({
      where: {
        id: subtaskId,
        OR: [{ selfTaskId: taskId }, { assignment: { taskId } }],
      },
      include: { assignment: subtaskAssignment },
    });
    if (!subtask)
      throw new NotFoundException('Подзадача не найдена или недоступна');
    await tx.globalTaskSubtask.delete({ where: { id: subtaskId } });
    await this.recalculateSubtaskParent(tx, taskId, subtask, now);
  }

  private async updateTaskAssignments(
    tx: Prisma.TransactionClient,
    id: string,
    dto: UpdateGlobalTaskDto,
    now: Date,
  ) {
    const task = await tx.globalTask.findUniqueOrThrow({
      where: { id },
      select: {
        selfAssigned: true,
        selfSubtasks: true,
        status: true,
        assignments: {
          include: { person: { select: { name: true } }, subtasks: true },
        },
      },
    });
    if (dto.assignToSelf && !task.selfAssigned)
      throw new BadRequestException(
        'Назначьте задачу через список исполнителей',
      );
    if (task.selfAssigned && dto.assignToSelf !== false) {
      if (dto.assigneeIds || dto.subtasks?.length)
        throw new BadRequestException(
          'Выберите сотрудников, чтобы распределить подзадачи',
        );
      if (dto.selfSubtasks?.length)
        await this.updateSelfSubtasks(tx, id, task, dto.selfSubtasks);
      return;
    }
    if (dto.selfSubtasks?.length)
      throw new BadRequestException('Укажите исполнителя для каждой подзадачи');

    const existing = new Map(
      task.assignments.map((assignment) => [assignment.personId, assignment]),
    );
    const personIds = dto.assigneeIds ?? [...existing.keys()];
    const selected = new Set(personIds);
    if (!selected.size)
      throw new BadRequestException('Выберите хотя бы одного исполнителя');
    const currentWork = new Map(
      task.assignments.flatMap((assignment) =>
        assignment.subtasks.map(
          (item) =>
            [item.id, { ...item, personId: assignment.personId }] as const,
        ),
      ),
    );
    if (task.selfAssigned) {
      for (const item of task.selfSubtasks)
        currentWork.set(item.id, { ...item, personId: '' });
    }
    const changes = dto.subtasks ?? [];
    const changed = new Map(
      changes.flatMap((item) => (item.id ? [[item.id, item] as const] : [])),
    );
    if (
      changed.size !== changes.filter((item) => item.id).length ||
      changes.some((item) => item.id && !currentWork.has(item.id))
    ) {
      throw new BadRequestException('Проверьте список подзадач этой задачи');
    }
    if (currentWork.size + changes.filter((item) => !item.id).length > 100)
      throw new BadRequestException('У задачи может быть до 100 подзадач');
    if (
      changes.some(
        (item) => !item.title.trim() || !selected.has(item.personId),
      ) ||
      [...currentWork.values()].some(
        (item) =>
          !selected.has(changed.get(item.id)?.personId ?? item.personId),
      )
    ) {
      throw new BadRequestException(
        'Назначьте каждой подзадаче исполнителя из выбранных сотрудников',
      );
    }

    const newcomers = personIds.filter((personId) => !existing.has(personId));
    const people = newcomers.length
      ? await tx.person.findMany({
          where: {
            id: { in: newcomers },
            OR: [{ status: null }, { status: { not: 'fired' } }],
          },
          select: { id: true, name: true },
        })
      : [];
    if (people.length !== newcomers.length)
      throw new BadRequestException('Один из выбранных сотрудников недоступен');
    const added = newcomers.length
      ? await tx.globalTaskAssignment.createManyAndReturn({
          data: newcomers.map((personId) => ({ taskId: id, personId })),
        })
      : [];
    const assignments = new Map(
      [...task.assignments, ...added].map((assignment) => [
        assignment.personId,
        assignment,
      ]),
    );
    const workByPerson = new Map(
      personIds.map((personId) => [personId, [] as { status: string }[]]),
    );
    for (const item of currentWork.values())
      workByPerson
        .get(changed.get(item.id)?.personId ?? item.personId)!
        .push(item);
    let position =
      Math.max(-1, ...[...currentWork.values()].map((item) => item.position)) +
      1;
    for (const item of changes) {
      const assignmentId = assignments.get(item.personId)!.id;
      const title = item.title.trim();
      if (item.id) {
        const previous = currentWork.get(item.id)!;
        if (
          previous.assignmentId !== assignmentId ||
          previous.title !== title
        ) {
          await tx.globalTaskSubtask.update({
            where: { id: item.id },
            data: { assignmentId, selfTaskId: null, title },
          });
        }
      } else {
        await tx.globalTaskSubtask.create({
          data: { assignmentId, title, position: position++ },
        });
        workByPerson.get(item.personId)!.push({ status: 'Назначено' });
      }
    }

    await tx.globalTaskAssignment.deleteMany({
      where: { taskId: id, personId: { notIn: personIds } },
    });
    const totals: { status: string }[] = [];
    for (const personId of personIds) {
      const assignment = assignments.get(personId)!;
      const work = workByPerson.get(personId)!;
      const status = work.length
        ? aggregateAssignmentStatus(work)
        : existing.get(personId)?.subtasks.length
          ? 'Назначено'
          : assignment.status;
      totals.push({ status });
      if (status !== assignment.status) {
        await tx.globalTaskAssignment.update({
          where: { id: assignment.id },
          data: {
            status,
            startedAt:
              status === 'Назначено' ? null : (assignment.startedAt ?? now),
            completedAt:
              status === 'Выполнено' ? (assignment.completedAt ?? now) : null,
          },
        });
      }
    }
    const names = new Map(people.map((person) => [person.id, person.name]));
    await tx.globalTask.update({
      where: { id },
      data: {
        selfAssigned: false,
        owners: personIds
          .map(
            (personId) =>
              existing.get(personId)?.person.name ?? names.get(personId),
          )
          .join(', '),
        status: aggregateAssignmentStatus(totals),
      },
    });
  }

  private async updateSelfSubtasks(
    tx: Prisma.TransactionClient,
    id: string,
    task: {
      status: string;
      selfSubtasks: { id: string; status: string; position: number }[];
    },
    changes: NonNullable<UpdateGlobalTaskDto['selfSubtasks']>,
  ) {
    const current = task.selfSubtasks;
    const existing = new Set(current.map((item) => item.id));
    const changedIds = changes.flatMap((item) => (item.id ? [item.id] : []));
    if (
      new Set(changedIds).size !== changedIds.length ||
      changedIds.some((item) => !existing.has(item))
    )
      throw new BadRequestException('Проверьте список подзадач этой задачи');
    if (current.length + changes.length - changedIds.length > 100)
      throw new BadRequestException('У задачи может быть до 100 подзадач');
    if (changes.some((item) => !item.title.trim()))
      throw new BadRequestException('Укажите название каждой личной подзадачи');
    let position = Math.max(-1, ...current.map((item) => item.position)) + 1;
    const statuses = current.map(({ status }) => ({ status }));
    for (const item of changes) {
      const title = item.title.trim();
      if (item.id) {
        await tx.globalTaskSubtask.update({
          where: { id: item.id },
          data: { title },
        });
      } else {
        const status =
          !statuses.length && task.status === 'В работе'
            ? 'В работе'
            : 'Назначено';
        await tx.globalTaskSubtask.create({
          data: { selfTaskId: id, title, position: position++, status },
        });
        statuses.push({ status });
      }
    }
    await tx.globalTask.update({
      where: { id },
      data: { status: aggregateAssignmentStatus(statuses) },
    });
  }

  async setStatus(id: string, dto: TaskStatusDto, user: RequestUser) {
    const task = await this.findOne(id, user);
    const ownSelfTask = task.selfAssigned && task.creatorId === user.userId;
    if (!user.personId && !ownSelfTask)
      throw new ForbiddenException('Учётная запись не связана с сотрудником');
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Serialize transitions for a shared task before calculating its total status.
      await tx.globalTask.update({
        where: { id },
        data: { updatedAt: now },
      });
      if (ownSelfTask) {
        const current = await tx.globalTask.findUniqueOrThrow({
          where: { id },
        });
        if (!current.selfAssigned || current.creatorId !== user.userId)
          throw new ConflictException(
            'Исполнитель задачи изменился. Обновите карточку.',
          );
        await this.saveBoardMove(tx, id, dto, user, 'mine');
        await this.setSelfTaskStatus(tx, id, current.status, dto.status);
        return;
      }
      const assignment = await tx.globalTaskAssignment.findUnique({
        where: { taskId_personId: { taskId: id, personId: user.personId! } },
      });
      if (!assignment)
        throw new ForbiddenException('Вы не назначены исполнителем');
      await this.saveBoardMove(tx, id, dto, user, 'mine');
      if (assignment.status === dto.status) return;
      await this.moveSubtasks(tx, { id: assignment.id }, dto.status);
      await tx.globalTaskAssignment.update({
        where: { id: assignment.id },
        data: {
          status: dto.status,
          startedAt:
            dto.status === 'Назначено' ? null : (assignment.startedAt ?? now),
          completedAt: dto.status === 'Выполнено' ? now : null,
        },
      });
      const assignments = await tx.globalTaskAssignment.findMany({
        where: { taskId: id },
        select: { status: true },
      });
      await tx.globalTask.update({
        where: { id },
        data: { status: aggregateAssignmentStatus(assignments) },
      });
    });
    return this.findOne(id, user);
  }

  async setSubtaskStatus(
    id: string,
    subtaskId: string,
    status: TaskStatus,
    user: RequestUser,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const assignmentScope: Prisma.GlobalTaskAssignmentWhereInput =
        canManageTasks(user)
          ? {
              OR: [
                { personId: user.personId || '__unlinked__' },
                { task: { creatorId: user.userId } },
              ],
            }
          : { personId: user.personId || '__unlinked__' };
      const selfScope = { selfAssigned: true, creatorId: user.userId };
      const { count } = await tx.globalTask.updateMany({
        where: {
          id,
          OR: [
            { ...selfScope, selfSubtasks: { some: { id: subtaskId } } },
            {
              assignments: {
                some: {
                  ...assignmentScope,
                  subtasks: { some: { id: subtaskId } },
                },
              },
            },
          ],
        },
        data: { updatedAt: now },
      });
      if (!count)
        throw new NotFoundException('Подзадача не найдена или недоступна');

      const subtask = await tx.globalTaskSubtask.findFirst({
        where: {
          id: subtaskId,
          OR: [
            { selfTaskId: id, selfTask: selfScope },
            { assignment: { taskId: id, ...assignmentScope } },
          ],
        },
        include: { assignment: subtaskAssignment },
      });
      if (!subtask)
        throw new NotFoundException('Подзадача не найдена или недоступна');
      if (subtask.status === status) return;
      await tx.globalTaskSubtask.update({
        where: { id: subtaskId },
        data: { status },
      });
      await this.recalculateSubtaskParent(tx, id, subtask, now);
    });
    return { ok: true };
  }

  private async recalculateSubtaskParent(
    tx: Prisma.TransactionClient,
    id: string,
    subtask: SubtaskParent,
    now: Date,
  ) {
    if (subtask.selfTaskId) {
      const selfSubtasks = await tx.globalTaskSubtask.findMany({
        where: { selfTaskId: id },
        select: { status: true },
      });
      if (selfSubtasks.length) {
        await tx.globalTask.update({
          where: { id },
          data: { status: aggregateAssignmentStatus(selfSubtasks) },
        });
      }
      return;
    }
    if (!subtask.assignmentId || !subtask.assignment)
      throw new NotFoundException('Подзадача не найдена или недоступна');
    const subtasks = await tx.globalTaskSubtask.findMany({
      where: { assignmentId: subtask.assignmentId },
      select: { status: true },
    });
    if (!subtasks.length) return;
    const assignmentStatus = aggregateAssignmentStatus(subtasks);
    await tx.globalTaskAssignment.update({
      where: { id: subtask.assignmentId },
      data: {
        status: assignmentStatus,
        startedAt:
          assignmentStatus === 'Назначено'
            ? null
            : (subtask.assignment.startedAt ?? now),
        completedAt:
          assignmentStatus === 'Выполнено'
            ? (subtask.assignment.completedAt ?? now)
            : null,
      },
    });
    const assignments = await tx.globalTaskAssignment.findMany({
      where: { taskId: id },
      select: { status: true },
    });
    await tx.globalTask.update({
      where: { id },
      data: { status: aggregateAssignmentStatus(assignments) },
    });
  }

  private async setSelfTaskStatus(
    tx: Prisma.TransactionClient,
    id: string,
    currentStatus: string,
    status: TaskStatus,
  ) {
    if (currentStatus === status) return;
    const where = { selfTaskId: id };
    if (status === 'В работе') {
      const first = await tx.globalTaskSubtask.findFirst({
        where: { ...where, status: currentStatus },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      if (first)
        await tx.globalTaskSubtask.update({
          where: { id: first.id },
          data: { status },
        });
    } else {
      await tx.globalTaskSubtask.updateMany({
        where: { ...where, status: { not: status } },
        data: { status },
      });
    }
    await tx.globalTask.update({ where: { id }, data: { status } });
  }

  private async moveSubtasks(
    tx: Prisma.TransactionClient,
    assignment: Prisma.GlobalTaskAssignmentWhereInput,
    status: TaskStatus,
  ) {
    if (status !== 'В работе') {
      await tx.globalTaskSubtask.updateMany({
        where: { assignment, status: { not: status } },
        data: { status },
      });
      return;
    }
    // Starting or reopening a card advances one subtask per assignment and preserves the others.
    const first = await tx.globalTaskSubtask.findMany({
      where: {
        assignment,
        OR: [
          { status: 'Назначено', assignment: { status: 'Назначено' } },
          { status: 'Выполнено', assignment: { status: 'Выполнено' } },
        ],
      },
      distinct: ['assignmentId'],
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    if (first.length)
      await tx.globalTaskSubtask.updateMany({
        where: { id: { in: first.map((item) => item.id) } },
        data: { status },
      });
  }
  setCreatedStatus(id: string, dto: TaskStatusDto, user: RequestUser) {
    return this.setAggregateStatus(id, dto, user, 'created');
  }
  setCompanyStatus(id: string, dto: TaskStatusDto, user: RequestUser) {
    return this.setAggregateStatus(id, dto, user, 'company');
  }
  setTeamStatus(id: string, dto: TaskStatusDto, user: RequestUser) {
    return this.setAggregateStatus(id, dto, user, 'team');
  }
  private async setAggregateStatus(
    id: string,
    dto: TaskStatusDto,
    user: RequestUser,
    scope: 'created' | 'company' | 'team',
  ) {
    if (scope !== 'team' && !canManageTasks(user))
      throw new ForbiddenException();
    await this.prisma.$transaction(async (tx) => {
      const members =
        scope === 'team' ? await this.teamMembers(user, tx) : null;
      if (scope === 'team' && !members)
        throw new NotFoundException('Задача не найдена');
      const where: Prisma.GlobalTaskWhereInput = members
        ? { id, selfAssigned: false, assignments: { some: members } }
        : scope === 'created'
          ? { id, creatorId: user.userId, selfAssigned: false }
          : { id, ...this.scope(user) };
      const now = new Date();
      // Lock the same task row as setStatus, restricted to the selected scope.
      const { count } = await tx.globalTask.updateMany({
        where,
        data: { updatedAt: now },
      });
      if (!count) {
        if (scope !== 'created')
          throw new NotFoundException('Задача не найдена');
        throw new ForbiddenException(
          'Изменить общий статус может постановщик задачи',
        );
      }
      await this.saveBoardMove(tx, id, dto, user, scope);

      const taskAssignments = { taskId: id, ...members };
      const task = members
        ? null
        : await tx.globalTask.findUniqueOrThrow({
            where: { id },
            select: { selfAssigned: true, status: true },
          });
      if (task?.selfAssigned) {
        await this.setSelfTaskStatus(tx, id, task.status, dto.status);
        return;
      }
      const currentStatus = members
        ? aggregateAssignmentStatus(
            await tx.globalTaskAssignment.findMany({
              where: taskAssignments,
              select: { status: true },
            }),
          )
        : task?.status;
      if (currentStatus === dto.status) return;

      if (dto.status === 'Назначено') {
        await this.moveSubtasks(tx, taskAssignments, dto.status);
        await tx.globalTaskAssignment.updateMany({
          where: taskAssignments,
          data: { status: dto.status, startedAt: null, completedAt: null },
        });
      } else {
        const assignments = {
          ...taskAssignments,
          status:
            dto.status === 'Выполнено'
              ? { not: 'Выполнено' }
              : currentStatus === 'Выполнено'
                ? 'Выполнено'
                : 'Назначено',
        };
        await this.moveSubtasks(tx, assignments, dto.status);
        await tx.globalTaskAssignment.updateMany({
          where: { ...assignments, startedAt: null },
          data: { startedAt: now },
        });
        await tx.globalTaskAssignment.updateMany({
          where: assignments,
          data: {
            status: dto.status,
            completedAt: dto.status === 'Выполнено' ? now : null,
          },
        });
      }
      const status = members
        ? aggregateAssignmentStatus(
            await tx.globalTaskAssignment.findMany({
              where: { taskId: id },
              select: { status: true },
            }),
          )
        : dto.status;
      await tx.globalTask.update({ where: { id }, data: { status } });
    });
    return scope === 'team'
      ? this.findTeamTask(id, user)
      : this.findOne(id, user);
  }
  async remove(id: string, user: RequestUser) {
    if (!canManageTasks(user)) throw new ForbiddenException();
    await this.findOne(id, user);
    return this.prisma.globalTask.delete({ where: { id } });
  }
}
