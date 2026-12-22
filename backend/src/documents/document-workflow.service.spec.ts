/* Jest matchers and mock.calls intentionally use Jest's untyped mock values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument */
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { DocumentsService } from './documents.service';
import { DocumentWorkflowService } from './document-workflow.service';
import { SignatureVerifierService } from './signature-verifier.service';

describe('Document workflow permissions and version locking', () => {
  const employee: RequestUser = {
    userId: 'author',
    email: 'employee@test.local',
    role: 'NONE',
  };
  const leader: RequestUser = {
    userId: 'leader',
    email: 'leader@test.local',
    role: 'DIRECTOR',
  };
  let service: DocumentWorkflowService;
  let documents: DocumentsService;
  let prisma: {
    document: {
      updateMany: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
      findMany: jest.Mock;
    };
    documentSigning: {
      upsert: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    user: {
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findMany: jest.Mock;
    };
    person: { findUnique: jest.Mock };
    department: { findMany: jest.Mock };
    vacation: { findMany: jest.Mock };
    approvalRule: { findMany: jest.Mock };
    approvalStep: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let findOne: jest.SpyInstance;
  let verify: jest.Mock;
  let doc: {
    id: string;
    departmentId: string;
    type: string;
    authorId: string;
    approverId: string;
    status: string;
    updatedAt: Date;
    subject: string;
    comment: string;
    amount: number;
    data: object;
    signatures: object[];
    attachments: object[];
    lines: object[];
    person: { name: string };
    department: { name: string };
    author: { name: string };
  };
  beforeEach(() => {
    doc = {
      id: 'document',
      departmentId: 'department',
      type: 'LETTER',
      authorId: 'author',
      approverId: 'leader',
      status: 'Черновик',
      updatedAt: new Date(),
      subject: 'Письмо',
      comment: 'Содержание',
      amount: 1000,
      data: {},
      signatures: [],
      attachments: [],
      lines: [],
      person: { name: 'Сотрудник' },
      department: { name: 'Отдел' },
      author: { name: 'Автор' },
    };
    Object.assign(doc, {
      approvalSteps: [
        { id: 'previous', position: 1, userId: 'previous', state: 'signed' },
        { id: 'final', position: 2, userId: 'leader', state: 'pending' },
      ],
    });
    prisma = {
      $queryRaw: jest.fn(),
      department: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 'department', parentId: null, organizationId: 'org' },
          ]),
      },
      approvalRule: { findMany: jest.fn().mockResolvedValue([]) },
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      approvalStep: {
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      document: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue(doc),
        delete: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      documentSigning: {
        upsert: jest.fn(),
        findUnique: jest
          .fn()
          .mockResolvedValue({ hash: 'hash', content: '{}' }),
        update: jest.fn(),
      },
      user: {
        findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
          Promise.all(
            (
              where?.id?.in || [
                'author',
                'leader',
                'second-leader',
                'accountant',
                'hr',
              ]
            ).map(
              (id) =>
                prisma.user.findUnique({ where: { id } }) as Promise<unknown>,
            ),
          ),
        ),
        findUnique: jest
          .fn()
          .mockImplementation(({ where }: { where: { id: string } }) =>
            Promise.resolve({
              id: where.id,
              name: 'Руководитель',
              role: (
                {
                  author: 'NONE',
                  leader: 'MANAGER',
                  'second-leader': 'BRANCH_DIRECTOR',
                  accountant: 'ACCOUNTING',
                  hr: 'HR',
                } as Record<string, string>
              )[where.id],
              isActive: true,
              person: { iin: '123456789012', departmentId: 'department' },
            }),
          ),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          name: 'Руководитель',
          isActive: true,
          role: 'DIRECTOR',
          person: { iin: '123456789012' },
        }),
      },
      person: {
        findUnique: jest.fn().mockResolvedValue({
          departmentId: 'department',
          user: { id: 'other' },
        }),
      },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );
    documents = new DocumentsService(prisma as unknown as PrismaService);
    findOne = jest
      .spyOn(documents, 'findOne')
      .mockImplementation(() =>
        Promise.resolve(
          doc as unknown as Awaited<ReturnType<DocumentsService['findOne']>>,
        ),
      );
    verify = jest.fn().mockResolvedValue({
      signerName: 'Руководитель',
      serialNumber: 'serial',
    });
    service = new DocumentWorkflowService(
      prisma as unknown as PrismaService,
      documents,
      { verify, configured: () => true } as unknown as SignatureVerifierService,
    );
  });
  afterEach(() => jest.restoreAllMocks());
  it('freezes a snapshot and queues the document for its assigned leader', async () => {
    prisma.user.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve({
          id: where.id,
          name: where.id,
          role: (
            {
              author: 'NONE',
              leader: 'MANAGER',
              'second-leader': 'BRANCH_DIRECTOR',
              accountant: 'ACCOUNTING',
              hr: 'HR',
            } as Record<string, string>
          )[where.id],
          isActive: true,
          person: { departmentId: 'department', iin: '123456789012' },
        }),
    );
    await service.submit(doc.id, 'leader', employee, 'second-leader');
    expect(prisma.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: doc.id,
          updatedAt: doc.updatedAt,
        }),
        data: expect.objectContaining({
          status: 'На подпись автора',
          approverId: 'author',
          stage: 1,
          signatures: expect.arrayContaining([
            expect.objectContaining({
              action: 'Отправлено на подпись',
              userId: employee.userId,
              route: expect.arrayContaining([
                expect.objectContaining({ position: 1, userId: 'author' }),
                expect.objectContaining({ position: 2, userId: 'leader' }),
                expect.objectContaining({
                  position: 3,
                  userId: 'accountant',
                }),
                expect.objectContaining({
                  position: 4,
                  userId: 'second-leader',
                }),
              ]),
            }),
          ]),
        }),
      }),
    );
    const snapshot = prisma.documentSigning.upsert.mock.calls[0][0].create;
    expect(JSON.parse(snapshot.content)).toMatchObject({
      documentId: doc.id,
      subject: doc.subject,
      comment: doc.comment,
      approverId: 'author',
    });
    const frozen = JSON.parse(snapshot.content) as {
      approvalRoute: { userId: string }[];
    };
    expect(frozen.approvalRoute.map((step) => step.userId)).toEqual([
      'author',
      'leader',
      'accountant',
      'second-leader',
    ]);
    expect(snapshot.hash).toMatch(/^[a-f0-9]{64}$/);
  });
  it('ignores manually supplied approvers and resolves the route automatically', async () => {
    const check = await service.preflight(
      doc.id,
      employee,
      'untrusted',
      'untrusted',
    );
    expect(check.ready).toBe(true);
    expect(check.route.map((p) => p.id)).toEqual([
      'author',
      'leader',
      'accountant',
      'second-leader',
    ]);
  });
  it('returns a read-only checklist with all errors and repeats checks on submit', async () => {
    doc.subject = '';
    doc.comment = '{{номер}}';
    doc.amount = -1;
    doc.data = { template: 'payment' };
    const result = await service.preflight(doc.id, employee);
    expect(result.ready).toBe(false);
    expect(result.issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(['subject', 'comment', 'amount', 'attachments']),
    );
    expect(prisma.document.updateMany).not.toHaveBeenCalled();
    expect(prisma.documentSigning.upsert).not.toHaveBeenCalled();
    await expect(
      service.submit(doc.id, 'leader', employee, 'second-leader'),
    ).rejects.toThrow('счёт');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('blocks submission of another author document', async () => {
    await expect(service.submit(doc.id, 'leader', leader)).rejects.toThrow(
      'свой черновик',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('submits without a leadership structure when only the specialist is assigned', async () => {
    prisma.user.findMany.mockResolvedValue([
      { id: 'author', role: 'NONE', person: { iin: '123456789012' } },
      { id: 'accountant', role: 'ACCOUNTING', person: { iin: '123456789013' } },
    ]);
    expect(await service.preflight(doc.id, employee)).toMatchObject({
      ready: true,
      route: [{ id: 'author' }, { id: 'accountant' }],
    });
    await service.submit(doc.id, undefined, employee);
    expect(prisma.approvalStep.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ position: 1, userId: 'author' }),
        expect.objectContaining({ position: 2, userId: 'accountant' }),
      ],
    });
  });

  it('uses the general director role for leave when the department has no leaders', async () => {
    doc.type = 'LEAVE';
    doc.data = { kind: 'без содержания' };
    Object.assign(doc, {
      startDate: new Date('2030-01-10'),
      endDate: new Date('2030-01-12'),
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'author', role: 'NONE', person: { iin: '123456789012' } },
      { id: 'hr', role: 'HR', person: { iin: '123456789013' } },
      { id: 'director', role: 'DIRECTOR', person: { iin: '123456789014' } },
    ]);
    expect(await service.preflight(doc.id, employee)).toMatchObject({
      ready: true,
      route: [{ id: 'author' }, { id: 'hr' }, { id: 'director' }],
    });
  });
  it('rejects submission if the draft changed while the snapshot was prepared', async () => {
    prisma.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.submit(doc.id, 'leader', employee, 'second-leader'),
    ).rejects.toThrow('уже изменён');
    expect(prisma.documentSigning.upsert).not.toHaveBeenCalled();
  });
  it('only assigned leaders can sign', async () => {
    doc.status = 'На подпись';
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, employee),
    ).rejects.toThrow('вашей подписи');
    expect(verify).not.toHaveBeenCalled();
  });
  it('rejects a stale signing version without verification', async () => {
    doc.status = 'На подпись';
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'old-version' }, leader),
    ).rejects.toThrow('Версия');
    expect(verify).not.toHaveBeenCalled();
  });
  it('records verified CMS, signer and server time', async () => {
    doc.status = 'На подпись';
    await service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader);
    expect(verify).toHaveBeenCalledWith('CMS', '{}', '123456789012');
    expect(prisma.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'На подпись',
          approverId: 'leader',
          updatedAt: doc.updatedAt,
        }),
        data: expect.objectContaining({
          status: 'Подписан',
          signedAt: expect.any(Date),
        }),
      }),
    );
    expect(prisma.documentSigning.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cms: 'CMS',
          signerName: 'Руководитель',
        }),
      }),
    );
  });
  it('blocks signing without an employee identity before external verification', async () => {
    doc.status = 'На подпись';
    prisma.user.findUniqueOrThrow.mockResolvedValue({ person: null });
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader),
    ).rejects.toThrow('ИИН');
    expect(verify).not.toHaveBeenCalled();
    expect(prisma.documentSigning.update).not.toHaveBeenCalled();
  });
  it('does not mark a failed signature as signed', async () => {
    doc.status = 'На подпись';
    verify.mockRejectedValue(new Error('invalid signature'));
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader),
    ).rejects.toThrow('invalid signature');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('does not save a signature when the account is disabled during external verification', async () => {
    doc.status = 'На подпись';
    verify.mockImplementation(() => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        isActive: false,
        role: 'DIRECTOR',
        person: { iin: '123456789012' },
      });
      return Promise.resolve({
        signerName: 'Руководитель',
        serialNumber: 'serial',
      });
    });
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader),
    ).rejects.toThrow('изменилась');
    expect(prisma.document.updateMany).not.toHaveBeenCalled();
  });
  it('advances a verified intermediate signature without declaring the whole document signed', async () => {
    doc.status = 'На подпись';
    prisma.documentSigning.findUnique.mockResolvedValue({
      documentId: doc.id,
      hash: 'hash',
      content: JSON.stringify({ approvalRoute: [{ position: 2, days: 2 }] }),
    });
    Object.assign(doc, {
      approvalSteps: [
        { id: 'first', position: 1, userId: 'leader', state: 'pending' },
        { id: 'second', position: 2, userId: 'accountant', state: 'pending' },
      ],
    });
    await service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader);
    expect(prisma.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'На подпись',
          approverId: 'accountant',
          stage: 2,
          signedAt: null,
        }),
      }),
    );
    expect(prisma.approvalStep.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'first' },
        data: expect.objectContaining({ state: 'signed', cms: 'CMS' }),
      }),
    );
    expect(prisma.documentSigning.update).not.toHaveBeenCalled();
    const next = prisma.approvalStep.update.mock.calls.find(
      ([call]) => call.where.id === 'second',
    )[0].data as { dueAt: Date; startedAt: Date };
    expect(next.dueAt.getTime() - next.startedAt.getTime()).toBe(2 * 86400000);
  });
  it('blocks skipping an unsigned previous stage', async () => {
    doc.status = 'На подпись';
    Object.assign(doc, {
      approvalSteps: [
        { id: 'first', position: 1, userId: 'other', state: 'pending' },
        { id: 'second', position: 2, userId: 'leader', state: 'pending' },
      ],
    });
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader),
    ).rejects.toThrow('Предыдущие этапы');
    expect(prisma.document.updateMany).not.toHaveBeenCalled();
  });
  it('freezes the automatically selected approval route', async () => {
    prisma.approvalRule.findMany.mockResolvedValue([
      {
        approverIds: ['leader', 'accountant', 'second-leader'],
        stepDays: [2, 3, 4],
      },
    ]);
    await service.submit(doc.id, 'untrusted', employee);
    expect(prisma.approvalStep.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ position: 1, userId: 'author' }),
        expect.objectContaining({ position: 2, userId: 'leader' }),
        expect.objectContaining({ position: 3, userId: 'accountant' }),
        expect.objectContaining({ position: 4, userId: 'second-leader' }),
      ],
    });
  });
  it('requires the author signature before progressing through all three approvers', async () => {
    const steps = ['author', 'leader', 'second-leader', 'accountant'].map(
      (id, i) => ({ id, userId: id, position: i + 1, state: 'pending' }),
    );
    Object.assign(doc, {
      status: 'На подпись автора',
      approverId: 'author',
      approvalSteps: steps,
    });
    prisma.documentSigning.findUnique.mockResolvedValue({
      hash: 'hash',
      content: JSON.stringify({ approvalRoute: steps }),
    });
    prisma.document.updateMany.mockImplementation(({ data }) => {
      Object.assign(doc, data);
      return Promise.resolve({ count: 1 });
    });
    prisma.approvalStep.update.mockImplementation(({ where, data }) => {
      Object.assign(
        steps.find((s) => s.id === where.id)!,
        data,
      );
      return Promise.resolve({});
    });
    const actors = [
      employee,
      { ...leader, role: 'MANAGER' as const },
      { ...leader, userId: 'second-leader', role: 'BRANCH_DIRECTOR' as const },
      { ...leader, userId: 'accountant', role: 'ACCOUNTING' as const },
    ];
    await expect(
      service.sign(doc.id, { hash: 'hash', cms: 'CMS' }, actors[1]),
    ).rejects.toThrow('вашей подписи');
    for (const [index, actor] of actors.entries()) {
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        isActive: true,
        role: actor.role,
        person: { iin: '123456789012' },
      });
      await service.sign(doc.id, { hash: 'hash', cms: 'CMS' }, actor);
      expect(doc.status).toBe(index === 3 ? 'Подписан' : 'На подпись');
      expect(steps[index].state).toBe('signed');
    }
    expect(verify).toHaveBeenCalledTimes(4);
    expect(prisma.documentSigning.update).toHaveBeenCalledTimes(1);
  });
  it('does not accept a signature if rejection happened during verification', async () => {
    doc.status = 'На подпись';
    prisma.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.sign(doc.id, { cms: 'CMS', hash: 'hash' }, leader),
    ).rejects.toThrow('уже изменён');
    expect(prisma.documentSigning.update).not.toHaveBeenCalled();
  });
  it('blocks edits of sent and signed documents', async () => {
    for (const status of ['На подпись', 'Подписан']) {
      doc.status = status;
      await expect(
        documents.update(doc.id, { subject: 'changed' }, employee),
      ).rejects.toThrow('свой черновик');
    }
    expect(prisma.document.update).not.toHaveBeenCalled();
  });
  it('locks draft edits against concurrent submission', async () => {
    await documents.update(doc.id, { subject: 'changed' }, employee);
    expect(prisma.document.update.mock.calls[0][0].where).toMatchObject({
      id: doc.id,
      updatedAt: doc.updatedAt,
      status: { in: ['Создано', 'Черновик', 'Отклонено'] },
    });
  });
  it('blocks arbitrary status updates and legacy approvals', async () => {
    await expect(
      documents.update(doc.id, { status: 'Подписан' }, employee),
    ).rejects.toThrow('процесс согласования');
    await expect(
      documents.advance(doc.id, leader, {
        role: 'DIRECTOR',
        user: 'Fake',
        date: '',
        action: 'signed',
      }),
    ).rejects.toThrow('ЭЦП');
  });
  it('only the assigned leader can return a pending document', async () => {
    doc.status = 'На подпись';
    await expect(
      documents.reject(doc.id, { reason: 'Вернуть' }, employee),
    ).rejects.toThrow('вашей подписи');
    await documents.reject(doc.id, { reason: ' Исправьте сумму ' }, leader);
    expect(prisma.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'Отклонено',
          data: { reason: 'Исправьте сумму' },
          signatures: [
            expect.objectContaining({
              user: 'Руководитель',
              reason: 'Исправьте сумму',
            }),
          ],
        }),
      }),
    );
  });
  it('requires a rejection reason', async () => {
    doc.status = 'На подпись';
    await expect(
      documents.reject(doc.id, { reason: ' ' }, leader),
    ).rejects.toThrow('причину');
  });
  it('does not change an approval step when a stale return is rejected', async () => {
    doc.status = 'На подпись';
    prisma.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      documents.reject(doc.id, { reason: 'Исправьте сумму' }, leader),
    ).rejects.toThrow('уже изменён');
    expect(prisma.approvalStep.updateMany).not.toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
  it('restricts employee reads to authored, own-person and assigned documents', async () => {
    expect(await documents.accessWhere(employee)).toMatchObject({
      OR: [
        { authorId: 'author' },
        { approverId: 'author' },
        { approvalSteps: { some: { userId: 'author' } } },
        { sourceDocument: { authorId: 'author' } },
        { sourceDocument: { approvalSteps: { some: { userId: 'author' } } } },
        { personnelOrder: { authorId: 'author' } },
        { person: { user: { id: 'author' } } },
      ],
    });
    expect(await documents.accessWhere(leader)).toEqual({});
  });
  it('blocks employee creation for another person', async () => {
    await expect(
      documents.create(
        { type: 'LETTER', personId: 'other', departmentId: 'department' },
        employee,
      ),
    ).rejects.toThrow('для себя');
  });
  it('enforces document read access when fetching the signature payload', async () => {
    findOne.mockRejectedValue(new Error('not found'));
    await expect(service.payload(doc.id, employee)).rejects.toThrow(
      'not found',
    );
    expect(prisma.documentSigning.findUnique).not.toHaveBeenCalled();
  });
  it('requires dates for leave but permits a general statement without dates', async () => {
    doc.type = 'LEAVE';
    doc.data = { kind: 'отпуск' };
    await expect(
      service.submit(doc.id, 'leader', employee, 'second-leader'),
    ).rejects.toThrow('даты');
    doc.data = { kind: 'другое' };
    await expect(
      service.submit(doc.id, 'leader', employee, 'second-leader'),
    ).resolves.toBeDefined();
  });
  it('clears the obsolete period when editing a general statement', async () => {
    doc.type = 'LEAVE';
    await documents.update(
      doc.id,
      { startDate: null, endDate: null, data: { kind: 'другое' } },
      employee,
    );
    expect(prisma.document.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ startDate: null, endDate: null }),
      }),
    );
  });
});
