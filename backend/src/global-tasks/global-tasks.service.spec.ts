/* Jest mocks intentionally expose untyped mock calls. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-call */
import { GlobalTasksService } from './global-tasks.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Employee tasks', () => {
  const employee: RequestUser = {
    userId: 'user',
    personId: 'person',
    email: 'user@example.kz',
    role: 'NONE',
    departmentId: null,
  };
  const manager: RequestUser = {
    ...employee,
    userId: 'manager',
    role: 'DIRECTOR',
  };
  let db: any, service: GlobalTasksService;
  beforeEach(() => {
    db = {
      globalTask: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      person: { findMany: jest.fn() },
      department: { findMany: jest.fn() },
      globalTaskAssignment: {
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      globalTaskSubtask: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
    };
    db.$transaction = jest.fn((work: (tx: any) => unknown) => work(db));
    service = new GlobalTasksService(db);
  });
  it('scopes both the task list and included assignees to the linked person', async () => {
    await service.findAll(employee);
    expect(db.globalTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { assignments: { some: { personId: 'person' } } },
            { selfAssigned: true, creatorId: 'user' },
          ],
        },
        include: expect.objectContaining({
          assignments: expect.objectContaining({
            where: { personId: 'person' },
          }),
        }),
      }),
    );
  });
  it('does not resolve assignment by an employee name or email when unlinked', async () => {
    await service.findAll({ ...employee, personId: null });
    expect(
      db.globalTask.findMany.mock.calls[0][0].where.OR[0].assignments.some
        .personId,
    ).toBe('__unlinked__');
  });
  it('returns not found for a guessed foreign task', async () => {
    db.globalTask.findFirst.mockResolvedValue(null);
    await expect(service.findOne('foreign', employee)).rejects.toThrow(
      'Задача не найдена',
    );
  });

  it('creates multiple subtasks under the assignment of the chosen employee', async () => {
    db.person.findMany.mockResolvedValue([
      { id: 'p1', name: 'First' },
      { id: 'p2', name: 'Second' },
    ]);
    await service.create(
      {
        title: 'Plan',
        text: 'Work',
        priority: 'Средний',
        assigneeIds: ['p1', 'p2'],
        subtasks: [
          { personId: 'p1', title: 'Draft' },
          { personId: 'p2', title: 'Review' },
          { personId: 'p1', title: 'Send' },
        ],
      },
      manager,
    );
    expect(
      db.globalTask.create.mock.calls[0][0].data.assignments.create,
    ).toEqual([
      {
        personId: 'p1',
        subtasks: {
          create: [
            { title: 'Draft', position: 0 },
            { title: 'Send', position: 2 },
          ],
        },
      },
      {
        personId: 'p2',
        subtasks: { create: [{ title: 'Review', position: 1 }] },
      },
    ]);
  });

  it('rejects a subtask assigned outside the selected employees', async () => {
    await expect(
      service.create(
        {
          title: 'Plan',
          text: 'Work',
          priority: 'Средний',
          assigneeIds: ['p1'],
          subtasks: [{ personId: 'p2', title: 'Review' }],
        },
        manager,
      ),
    ).rejects.toThrow('выберите одного из исполнителей');
    expect(db.globalTask.create).not.toHaveBeenCalled();
  });

  it('restricts team tasks and assignees to the designated organization', async () => {
    const director: RequestUser = {
      ...employee,
      role: 'BRANCH_DIRECTOR',
      departmentId: 'foreign',
      managedOrganizationId: 'organization',
    };
    db.department.findMany.mockResolvedValue([
      { id: 'first' },
      { id: 'second' },
    ]);
    db.globalTask.findMany.mockResolvedValue([
      {
        owners: 'Внутренний, Посторонний',
        status: 'В работе',
        assignments: [{ status: 'Выполнено', person: { name: 'Внутренний' } }],
      },
    ]);
    const [task] = await service.findTeam(director);
    expect(task).toMatchObject({ owners: 'Внутренний', status: 'Выполнено' });
    const members = { person: { departmentId: { in: ['first', 'second'] } } };
    expect(db.globalTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          selfAssigned: false,
          assignments: { some: members },
        }),
        include: expect.objectContaining({
          assignments: expect.objectContaining({ where: members }),
        }),
      }),
    );
  });

  it('rejects team reads by ordinary employees and fails closed without an assignment', async () => {
    await expect(service.findTeam(employee)).rejects.toThrow(
      'доступны руководителям',
    );
    await expect(
      service.findTeam({ ...employee, role: 'MANAGER' }),
    ).resolves.toEqual([]);
    expect(db.globalTask.findMany).not.toHaveBeenCalled();
  });
  it.each(['DIRECTOR', 'DEPUTY', 'ADMIN'] as const)(
    'scopes the personal list for %s to actual assignments',
    async (role) => {
      await service.findAll({ ...manager, role }, true);
      expect(db.globalTask.findMany.mock.calls[0][0].where).toEqual({
        OR: [
          { assignments: { some: { personId: 'person' } } },
          { selfAssigned: true, creatorId: 'manager' },
        ],
      });
    },
  );
  it('keeps another leaders self-assigned tasks out of management access', async () => {
    await service.findAll(manager);
    expect(db.globalTask.findMany.mock.calls[0][0].where).toEqual({
      OR: [
        { selfAssigned: false },
        { selfAssigned: true, creatorId: 'manager' },
      ],
    });
  });
  it('creates and completes a self-assigned task without an employee card', async () => {
    const unlinked = { ...manager, personId: null };
    await service.create(
      {
        title: 'Personal',
        text: 'Work',
        priority: 'Средний',
        assignToSelf: true,
        selfSubtasks: [{ title: ' Draft ' }, { title: 'Review' }],
      },
      unlinked,
    );
    expect(db.person.findMany).not.toHaveBeenCalled();
    expect(db.globalTask.create.mock.calls[0][0].data).toMatchObject({
      selfAssigned: true,
      creatorId: 'manager',
      assignments: { create: [] },
      selfSubtasks: {
        create: [
          { title: 'Draft', position: 0 },
          { title: 'Review', position: 1 },
        ],
      },
    });
    db.globalTask.findFirst.mockResolvedValue({
      id: 'own',
      selfAssigned: true,
      creatorId: 'manager',
    });
    db.globalTask.findUniqueOrThrow
      .mockResolvedValueOnce({
        selfAssigned: true,
        creatorId: 'manager',
        status: 'Назначено',
      })
      .mockResolvedValueOnce({
        selfAssigned: true,
        creatorId: 'manager',
        status: 'В работе',
      });
    db.globalTaskSubtask.findFirst.mockResolvedValue({ id: 'first' });
    await service.setStatus('own', { status: 'В работе' }, unlinked);
    expect(db.globalTaskSubtask.update).toHaveBeenCalledWith({
      where: { id: 'first' },
      data: { status: 'В работе' },
    });
    await service.setStatus('own', { status: 'Выполнено' }, unlinked);
    expect(db.globalTaskSubtask.updateMany).toHaveBeenCalledWith({
      where: { selfTaskId: 'own', status: { not: 'Выполнено' } },
      data: { status: 'Выполнено' },
    });
    expect(db.globalTask.update).toHaveBeenLastCalledWith({
      where: { id: 'own' },
      data: { status: 'Выполнено' },
    });
    expect(db.globalTaskAssignment.update).not.toHaveBeenCalled();
  });
  it('rejects mixed assignees and lets a personal task go directly to completed', async () => {
    await expect(
      service.create(
        {
          title: 'Personal',
          text: 'Work',
          priority: 'Средний',
          assignToSelf: true,
          assigneeIds: ['person'],
        },
        manager,
      ),
    ).rejects.toThrow('Выберите');
    db.globalTask.findFirst.mockResolvedValue({
      id: 'own',
      selfAssigned: true,
      creatorId: 'manager',
    });
    db.globalTask.findUniqueOrThrow.mockResolvedValue({
      selfAssigned: true,
      creatorId: 'manager',
      status: 'Назначено',
    });
    await service.setStatus('own', { status: 'Выполнено' }, manager);
    expect(db.globalTask.update).toHaveBeenLastCalledWith({
      where: { id: 'own' },
      data: { status: 'Выполнено' },
    });
  });
  it('aggregates self-assigned work after a subtask changes without touching employee assignments', async () => {
    db.globalTask.updateMany.mockResolvedValue({ count: 1 });
    db.globalTaskSubtask.findFirst.mockResolvedValue({
      selfTaskId: 'own',
      status: 'Назначено',
    });
    db.globalTaskSubtask.findMany.mockResolvedValue([
      { status: 'Выполнено' },
      { status: 'Назначено' },
    ]);
    await service.setSubtaskStatus('own', 'first', 'Выполнено', {
      ...manager,
      personId: null,
    });
    expect(db.globalTask.updateMany.mock.calls[0][0].where.OR[0]).toEqual({
      selfAssigned: true,
      creatorId: manager.userId,
      selfSubtasks: { some: { id: 'first' } },
    });
    expect(db.globalTask.update).toHaveBeenLastCalledWith({
      where: { id: 'own' },
      data: { status: 'В работе' },
    });
    expect(db.globalTaskAssignment.update).not.toHaveBeenCalled();
  });
  it('does not let employees create or edit global tasks', async () => {
    await expect(service.create({} as any, employee)).rejects.toThrow();
    await expect(
      service.update('task', { title: 'Changed' }, employee),
    ).rejects.toThrow();
    await expect(service.remove('task', employee)).rejects.toThrow();
  });

  it('reorders only the selected assignee’s subtasks and preserves their status', async () => {
    db.globalTask.updateMany.mockResolvedValue({ count: 1 });
    db.globalTaskSubtask.findMany.mockResolvedValue([
      { id: 'first', position: 0 },
      { id: 'second', position: 1 },
    ]);
    await expect(
      service.update(
        'task',
        {
          subtaskOrder: { personId: 'person', subtaskIds: ['first', 'other'] },
        },
        manager,
      ),
    ).rejects.toThrow('Список подзадач изменился');
    expect(db.globalTaskSubtask.update).not.toHaveBeenCalled();

    await service.update(
      'task',
      {
        subtaskOrder: { personId: 'person', subtaskIds: ['second', 'first'] },
      },
      manager,
    );
    expect(db.globalTaskSubtask.findMany).toHaveBeenLastCalledWith({
      where: {
        assignment: {
          taskId: 'task',
          personId: 'person',
          task: { selfAssigned: false },
        },
      },
      select: { id: true, position: true },
    });
    expect(db.globalTaskSubtask.update.mock.calls).toEqual([
      [{ where: { id: 'second' }, data: { position: 0 } }],
      [{ where: { id: 'first' }, data: { position: 1 } }],
    ]);
  });

  it('deletes only a subtask of the selected task and aggregates the remaining work', async () => {
    db.globalTask.updateMany.mockResolvedValue({ count: 1 });
    db.globalTaskSubtask.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ selfTaskId: 'task' });
    await expect(
      service.update('task', { removeSubtaskId: 'foreign' }, manager),
    ).rejects.toThrow('Подзадача не найдена');
    expect(db.globalTaskSubtask.delete).not.toHaveBeenCalled();
    db.globalTaskSubtask.findMany.mockResolvedValue([{ status: 'Выполнено' }]);
    await service.update('task', { removeSubtaskId: 'step' }, manager);
    expect(db.globalTaskSubtask.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          id: 'step',
          OR: [{ selfTaskId: 'task' }, { assignment: { taskId: 'task' } }],
        },
      }),
    );
    expect(db.globalTaskSubtask.delete).toHaveBeenCalledWith({
      where: { id: 'step' },
    });
    expect(db.globalTask.update).toHaveBeenCalledWith({
      where: { id: 'task' },
      data: { status: 'Выполнено' },
    });
  });
  it('creates assignments by identifiers and records the creator', async () => {
    db.person.findMany.mockResolvedValue([
      { id: 'p1', name: 'Same name' },
      { id: 'p2', name: 'Same name' },
    ]);
    await service.create(
      {
        title: 'Test',
        text: 'Description',
        priority: 'Средний',
        assigneeIds: ['p1', 'p2'],
      },
      manager,
    );
    expect(db.globalTask.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          creatorId: 'manager',
          status: 'Назначено',
          assignments: { create: [{ personId: 'p1' }, { personId: 'p2' }] },
        }),
      }),
    );
  });
  it('rejects nonexistent or fired assignees', async () => {
    db.person.findMany.mockResolvedValue([]);
    await expect(
      service.create(
        {
          title: 'Test',
          text: 'Description',
          priority: 'Средний',
          assigneeIds: ['missing'],
        },
        manager,
      ),
    ).rejects.toThrow('Проверьте');
  });
  it('updates only the current persons assignment and preserves other assignees progress', async () => {
    db.globalTask.findFirst.mockResolvedValue({ id: 'task' });
    db.globalTaskAssignment.findUnique.mockResolvedValue({
      id: 'own',
      status: 'В работе',
    });
    db.globalTaskAssignment.findMany.mockResolvedValue([
      { status: 'Выполнено' },
      { status: 'Назначено' },
    ]);
    await service.setStatus('task', { status: 'Выполнено' }, employee);
    expect(db.globalTaskAssignment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'own' },
        data: expect.objectContaining({
          status: 'Выполнено',
          completedAt: expect.any(Date),
        }),
      }),
    );
    expect(db.globalTask.update).toHaveBeenLastCalledWith({
      where: { id: 'task' },
      data: { status: 'В работе' },
    });
  });
  it('finishes a task only after every assignee completes it', async () => {
    db.globalTask.findFirst.mockResolvedValue({ id: 'task' });
    db.globalTaskAssignment.findUnique.mockResolvedValue({
      id: 'own',
      status: 'В работе',
    });
    db.globalTaskAssignment.findMany.mockResolvedValue([
      { status: 'Выполнено' },
    ]);
    await service.setStatus('task', { status: 'Выполнено' }, employee);
    expect(db.globalTask.update).toHaveBeenLastCalledWith({
      where: { id: 'task' },
      data: { status: 'Выполнено' },
    });
  });
  it('rejects an unassigned manager changing a personal assignment', async () => {
    db.globalTask.findFirst.mockResolvedValue({ id: 'task' });
    db.globalTaskAssignment.findUnique.mockResolvedValue(null);
    await expect(
      service.setStatus('task', { status: 'В работе' }, manager),
    ).rejects.toThrow('Вы не назначены');
    expect(db.globalTaskAssignment.update).not.toHaveBeenCalled();
  });
});
