/* Jest asymmetric matchers intentionally return untyped matcher values. */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { DocumentsService } from './documents.service';
import { DocumentWorkflowService } from './document-workflow.service';
import { PrismaService } from '../prisma/prisma.service';
import { SignatureVerifierService } from './signature-verifier.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Delegated document decisions', () => {
  const user: RequestUser = {
    userId: 'deputy',
    email: 'test@local',
    role: 'HR',
    personId: null,
    departmentId: null,
  };
  const grant = {
    id: 'grant',
    principalId: 'principal',
    deputyId: user.userId,
    principal: {
      id: 'principal',
      name: 'Основной',
      role: 'MANAGER',
      isActive: true,
      personId: null,
    },
    deputy: {
      id: user.userId,
      name: 'Заместитель',
      role: user.role,
      isActive: true,
      personId: null,
    },
  };
  const snapshot = {
    hash: 'hash',
    content: JSON.stringify({
      approvalRoute: [{ position: 1 }, { position: 2, days: 3 }],
    }),
  };
  const document = {
    id: 'doc',
    authorId: 'author',
    personId: 'employee',
    status: 'На подпись',
    approverId: 'principal',
    updatedAt: new Date(),
    stage: 1,
    signatures: [],
    data: {},
    approvalSteps: [
      { id: 'first', position: 1, userId: 'principal', state: 'pending' },
      { id: 'second', position: 2, userId: 'second-person', state: 'pending' },
    ],
  };
  const tx = {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
    approvalDelegation: { findMany: jest.fn() },
    document: { updateMany: jest.fn() },
    documentSigning: { findUnique: jest.fn(), update: jest.fn() },
    approvalStep: {
      update: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    user: { findUniqueOrThrow: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: jest.fn((callback: (value: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const documents = new DocumentsService(db as unknown as PrismaService);
  const verify = jest.fn();
  const workflow = new DocumentWorkflowService(
    db as unknown as PrismaService,
    documents,
    { verify } as unknown as SignatureVerifierService,
  );
  it('allows director veto outside the assigned step and records the actor', async () => {
    await documents.reject(
      document.id,
      { reason: 'Отменить заявку' },
      {
        ...user,
        userId: 'director',
        role: 'DIRECTOR',
      },
    );
    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: document.id,
          status: 'На подпись',
          updatedAt: document.updatedAt,
        },
        data: expect.objectContaining({
          status: 'Отклонено',
          signatures: expect.arrayContaining([
            expect.objectContaining({
              userId: 'director',
              role: 'DIRECTOR',
              reason: 'Отменить заявку',
            }),
          ]),
        }),
      }),
    );
  });
  it('does not let the director veto a completed document', async () => {
    jest.spyOn(documents, 'findOne').mockResolvedValue({
      ...document,
      status: 'Подписан',
    } as unknown as Awaited<ReturnType<DocumentsService['findOne']>>);
    await expect(
      documents.reject(
        document.id,
        { reason: 'Отменить' },
        {
          ...user,
          userId: 'director',
          role: 'DIRECTOR',
        },
      ),
    ).rejects.toThrow('Документ не ожидает вашей подписи');
    expect(tx.document.updateMany).not.toHaveBeenCalled();
  });
  it('prevents a concurrent final signature from being overwritten by director veto', async () => {
    tx.document.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      documents.reject(
        document.id,
        { reason: 'Отменить' },
        {
          ...user,
          userId: 'director',
          role: 'DIRECTOR',
        },
      ),
    ).rejects.toThrow('Документ уже изменён');
    expect(tx.approvalStep.updateMany).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .spyOn(documents, 'findOne')
      .mockResolvedValue(
        document as unknown as Awaited<ReturnType<DocumentsService['findOne']>>,
      );
    tx.approvalDelegation.findMany.mockResolvedValue([grant]);
    tx.document.updateMany.mockResolvedValue({ count: 1 });
    tx.documentSigning.findUnique.mockResolvedValue(snapshot);
    tx.user.findUniqueOrThrow.mockResolvedValue({
      name: 'Заместитель',
      isActive: true,
      role: 'HR',
      person: { iin: '123456789012' },
    });
    verify.mockResolvedValue({
      signerName: 'Сертификат заместителя',
      serialNumber: 'serial',
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('signs the principal’s step with the deputy’s identity and keeps the frozen version', async () => {
    await workflow.sign(document.id, { hash: 'hash', cms: 'CMS' }, user);
    expect(verify).toHaveBeenCalledWith(
      'CMS',
      snapshot.content,
      '123456789012',
    );
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.approvalStep.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'first' },
        data: expect.objectContaining({
          state: 'signed',
          actedById: user.userId,
        }),
      }),
    );
    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ approverId: 'principal' }),
        data: expect.objectContaining({
          approverId: 'second-person',
          signatures: expect.arrayContaining([
            expect.objectContaining({
              userId: user.userId,
              delegationId: grant.id,
              actingFor: { id: 'principal', name: 'Основной' },
              content: snapshot.content,
            }),
          ]),
        }),
      }),
    );
    expect(tx.documentSigning.update).not.toHaveBeenCalled();
  });
  it('rechecks permission after certificate verification and rejects a revoked/expired grant', async () => {
    verify.mockImplementation(() => {
      tx.approvalDelegation.findMany.mockResolvedValue([]);
      return Promise.resolve({ signerName: 'Заместитель' });
    });
    await expect(
      workflow.sign(document.id, { hash: 'hash', cms: 'CMS' }, user),
    ).rejects.toThrow('Замещение больше не действует');
    expect(tx.document.updateMany).not.toHaveBeenCalled();
    expect(tx.approvalStep.update).not.toHaveBeenCalled();
  });
  it('keeps the original final approver when a deputy completes the route', async () => {
    jest.spyOn(documents, 'findOne').mockResolvedValue({
      ...document,
      stage: 2,
      approvalSteps: [
        {
          id: 'previous',
          position: 1,
          userId: 'previous-person',
          state: 'signed',
        },
        { id: 'final', position: 2, userId: 'principal', state: 'pending' },
      ],
    } as unknown as Awaited<ReturnType<DocumentsService['findOne']>>);
    await workflow.sign(document.id, { hash: 'hash', cms: 'CMS' }, user);
    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'Подписан',
          approverId: 'principal',
        }),
      }),
    );
    expect(tx.documentSigning.update).toHaveBeenCalledTimes(1);
  });
  it('records a participant on legacy documents without route rows after a delegated return', async () => {
    jest.spyOn(documents, 'findOne').mockResolvedValue({
      ...document,
      approvalSteps: [],
    } as unknown as Awaited<ReturnType<DocumentsService['findOne']>>);
    await documents.reject(document.id, { reason: 'Уточните сумму' }, user);
    expect(tx.approvalStep.create).toHaveBeenCalledWith({
      data: {
        documentId: document.id,
        position: 1,
        userId: 'principal',
        actedById: user.userId,
        state: 'rejected',
      },
    });
  });
  it('rejects expired/revoked grants before verifying a certificate', async () => {
    tx.approvalDelegation.findMany.mockResolvedValue([]);
    await expect(
      workflow.sign(document.id, { hash: 'hash', cms: 'CMS' }, user),
    ).rejects.toThrow('вашей подписи');
    expect(verify).not.toHaveBeenCalled();
  });
  it('returns the principal’s step and records who acted in their place', async () => {
    await documents.reject(document.id, { reason: 'Уточните сумму' }, user);
    expect(tx.approvalStep.updateMany).toHaveBeenCalledWith({
      where: { documentId: document.id, userId: 'principal', state: 'pending' },
      data: { state: 'rejected', actedById: user.userId },
    });
    expect(tx.document.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          signatures: expect.arrayContaining([
            expect.objectContaining({
              user: 'Заместитель',
              actingFor: { id: 'principal', name: 'Основной' },
              step: 1,
            }),
          ]),
        }),
      }),
    );
  });
  it('limits delegated read access to currently assigned documents while keeping acted-step access', async () => {
    const where = await documents.accessWhere(user);
    expect(where).toMatchObject({
      OR: expect.arrayContaining([
        { status: 'На подпись', approverId: { in: ['principal'] } },
        { approvalSteps: { some: { actedById: user.userId } } },
      ]),
    });
    tx.approvalDelegation.findMany.mockResolvedValue([]);
    const after = await documents.accessWhere(user);
    expect(after).not.toMatchObject({
      OR: expect.arrayContaining([
        { status: 'На подпись', approverId: { in: ['principal'] } },
      ]),
    });
  });
});
