import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import { basename, join } from 'path';
import { uploadsRoot } from '../common/paths';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { DocumentsService } from './documents.service';
import { SignatureVerifierService } from './signature-verifier.service';
import { testSignatureSerial } from './test-signature';
import { SignDocumentDto, SigningVersionDto } from './dto/workflow.dto';
import {
  testWorkflowAccount,
  testWorkflowOrganization,
  testWorkflowPerson,
} from '../auth/test-workflow';
import { lockDelegations } from './approval-access';
import { completeEmployeeAdmission } from './employee-admission';
import {
  submissionIssues,
  type SubmissionIssue,
} from './submission-validation';
import { submissionContextIssues } from './submission-checks';
import { tripPersonIds } from './trip-participants';
import {
  automaticRoute,
  branchDirector,
  finalApprovalRole,
} from './automatic-route';
import {
  jsonFields,
  orderBasisIssues,
  personnelKind,
} from './personnel-workflow';

const leaders = [
  'ADMIN',
  'DIRECTOR',
  'DEPUTY',
  'BRANCH_DIRECTOR',
  'MANAGER',
  'ACCOUNTING',
  'HR',
];
const draftStatuses = ['Создано', 'Черновик', 'Отклонено'];

@Injectable()
export class DocumentWorkflowService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly verifier: SignatureVerifierService,
  ) {}

  async approvers(user: RequestUser) {
    const people = await this.prisma.user.findMany({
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
        id: { not: user.userId },
        personId: { not: null },
      },
      select: {
        id: true,
        name: true,
        role: true,
        managedOrganizationId: true,
        managedOrganization: { select: { name: true } },
        person: {
          select: {
            name: true,
            departmentId: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
    });
    return people.map((person) => ({
      ...person,
      name: person.person?.name || person.name,
    }));
  }

  private async prepareSubmission(
    id: string,
    user: RequestUser,
    first?: string,
    second?: string,
  ) {
    const doc = await this.documents.findOne(id, user);
    if (doc.authorId !== user.userId || !draftStatuses.includes(doc.status))
      throw new ForbiddenException('Отправить можно только свой черновик');
    const rules = await this.prisma.approvalRule.findMany({
      where: {
        active: true,
        documentType: doc.type,
        minAmount: { lte: doc.amount || 0 },
        OR: [{ departmentId: null }, { departmentId: doc.departmentId }],
      },
      orderBy: [{ minAmount: 'desc' }, { createdAt: 'desc' }],
    });
    rules.sort(
      (a, b) =>
        Number(b.departmentId === doc.departmentId) -
        Number(a.departmentId === doc.departmentId),
    );
    void first;
    void second;
    const issues: SubmissionIssue[] = submissionIssues(doc);
    const [candidates, departments, contextIssues] = await Promise.all([
      this.prisma.user.findMany({
        where: {
          OR: [
            { isActive: true },
            {
              id: { in: rules.flatMap((rule) => rule.approverIds.slice(1, 2)) },
            },
          ],
        },
        select: {
          id: true,
          name: true,
          role: true,
          isActive: true,
          managedOrganizationId: true,
          personId: true,
          person: {
            select: { name: true, departmentId: true, iin: true, status: true },
          },
        },
      }),
      this.prisma.department.findMany({
        select: { id: true, parentId: true, organizationId: true },
      }),
      submissionContextIssues(this.prisma, doc, user),
    ]);
    issues.push(...contextIssues);
    const finalRole = finalApprovalRole(doc.type, doc.amount || 0, doc.data);
    const trainingOrganization = testWorkflowOrganization();
    const trainingDocument =
      !!trainingOrganization &&
      doc.department.organization?.id === trainingOrganization;
    // Separate financial and HR rules for letters without a user-selected destination.
    for (let i = rules.length - 1; i >= 0; i--) {
      const specialist = rules[i].approverIds[1];
      if (
        rules[i].approverIds.length !== 3 ||
        candidates.find((p) => p.id === specialist)?.role !== finalRole
      )
        rules.splice(i, 1);
    }
    let routeIds: string[] = [];
    try {
      routeIds =
        doc.type === 'HR_CHANGE' && doc.sourceDocumentId
          ? []
          : doc.type === 'HR_CHANGE'
            ? [
                branchDirector(
                  doc.departmentId,
                  candidates,
                  departments,
                  rules[0]?.approverIds[2],
                ),
              ]
            : automaticRoute(
                doc.departmentId,
                finalApprovalRole(doc.type, doc.amount || 0, doc.data),
                candidates,
                departments,
                rules[0]?.approverIds,
                false,
                trainingDocument
                  ? undefined
                  : { requireDirector: !!personnelKind(doc) },
              );
    } catch (error) {
      issues.push({
        code: 'route.configuration',
        field: 'route',
        message: error instanceof Error ? error.message : 'Маршрут не настроен',
      });
    }
    if (doc.sourceDocumentId) {
      const source = await this.prisma.document.findUniqueOrThrow({
        where: { id: doc.sourceDocumentId },
        include: {
          signing: true,
          approvalSteps: { orderBy: { position: 'asc' } },
        },
      });
      issues.push(
        ...orderBasisIssues(doc, source).map((message) => ({
          code: 'hr.basis',
          field: 'sourceDocument',
          message,
        })),
      );
      const directorId = source.approvalSteps.at(-1)?.userId;
      if (directorId) routeIds = [directorId];
    }
    const beneficiaries = tripPersonIds(doc);
    if (
      routeIds.includes(user.userId) ||
      candidates.some(
        (p) =>
          routeIds.includes(p.id) &&
          p.personId &&
          doc.type !== 'HR_CHANGE' &&
          beneficiaries.includes(p.personId),
      )
    )
      issues.push({
        code: 'route.conflict',
        field: 'route',
        message:
          'Автор и получатели не могут согласовать собственную заявку. Настройте замещение руководителя.',
      });
    routeIds = [user.userId, ...routeIds];
    const routeUsers = routeIds.flatMap((id) =>
      candidates
        .filter((p) => p.id === id)
        .map((p) => ({ ...p, name: p.person?.name || p.name })),
    );
    if (
      routeUsers.length !== routeIds.length ||
      routeUsers.some(
        (p) =>
          p.person?.status === 'fired' ||
          !/^\d{12}$/.test(p.person?.iin?.trim() || ''),
      )
    )
      issues.push({
        code: 'route.iin',
        field: 'route',
        message:
          'У каждого подписанта, включая автора, должна быть действующая карточка с корректным ИИН.',
      });
    return { doc, rules, routeIds, routeUsers, issues };
  }

  async preflight(
    id: string,
    user: RequestUser,
    first?: string,
    second?: string,
  ) {
    const prepared = await this.prepareSubmission(id, user, first, second);
    return {
      ready: prepared.issues.length === 0,
      issues: prepared.issues,
      checkedAt: new Date().toISOString(),
      documentUpdatedAt: prepared.doc.updatedAt.toISOString(),
      route: prepared.routeUsers.map((person) => ({
        id: person.id,
        name: person.name,
      })),
    };
  }

  async submit(
    id: string,
    approverId: string | undefined,
    user: RequestUser,
    secondApproverId?: string,
  ) {
    const { doc, rules, routeIds, routeUsers, issues } =
      await this.prepareSubmission(id, user, approverId, secondApproverId);
    if (issues.length)
      throw new BadRequestException({
        message: issues.map((issue) => issue.message).join(' '),
        issues,
      });
    approverId = routeIds[0];
    const approver = routeUsers[0];
    const attachments: { name: string; sha256: string }[] = [];
    for (const file of doc.attachments) {
      if (
        file.path !== `/uploads/${file.fileName}` ||
        basename(file.fileName) !== file.fileName ||
        file.fileName.includes('\\') ||
        file.fileName.includes('/')
      )
        throw new BadRequestException('Некорректное вложение');
      try {
        attachments.push({
          name: file.originalName,
          sha256: createHash('sha256')
            .update(await readFile(join(uploadsRoot, file.fileName)))
            .digest('hex'),
        });
      } catch {
        throw new BadRequestException(
          `Вложение недоступно: ${file.originalName}`,
        );
      }
    }
    const submittedAt = new Date();
    const stepIndexByRole: Partial<Record<string, number>> = {
      MANAGER: 0,
      HR: 1,
      ACCOUNTING: 1,
    };
    const routeDays = (index: number) =>
      index === 0
        ? null
        : rules[0]?.stepDays?.[
            doc.type === 'HR_CHANGE'
              ? 2
              : (stepIndexByRole[routeUsers[index].role] ?? 2)
          ] || 3;
    const editableOrganization = jsonFields(doc.data).organizationName;
    let snapshotData: Prisma.JsonValue = {
      ...jsonFields(doc.data),
      organizationName:
        doc.type === 'HR_CHANGE' &&
        typeof editableOrganization === 'string' &&
        editableOrganization.trim()
          ? editableOrganization
          : doc.department.organization?.name || '',
      recipientName: routeUsers.at(-1)?.name || '',
    };
    if (
      doc.type === 'TRIP' &&
      doc.data &&
      typeof doc.data === 'object' &&
      !Array.isArray(doc.data) &&
      Array.isArray(doc.data.employees)
    ) {
      const participants = await this.prisma.person.findMany({
        where: { id: { in: tripPersonIds(doc) } },
        select: { id: true, name: true },
      });
      snapshotData = {
        ...jsonFields(snapshotData),
        employees: doc.data.employees.map((entry) =>
          entry && typeof entry === 'object' && !Array.isArray(entry)
            ? {
                ...entry,
                name:
                  participants.find((person) => person.id === entry.personId)
                    ?.name || '',
              }
            : entry,
        ),
      };
    }
    const content = JSON.stringify(
      {
        workflowVersion: 2,
        documentId: doc.id,
        sourceDocumentId: doc.sourceDocumentId,
        sourceHash: doc.sourceHash,
        type: doc.type,
        number: doc.number,
        date: doc.date || doc.createdAt,
        subject: doc.subject,
        employee: doc.person.name,
        employeeId: doc.personId,
        departmentId: doc.departmentId,
        department: doc.department.name,
        author: doc.author.name,
        approver: approver.name,
        approverId,
        approvalRoute: routeUsers.map((person, index) => ({
          position: index + 1,
          userId: person.id,
          name: person.name,
          role: person.role,
          days: routeDays(index),
        })),
        submittedAt: submittedAt.toISOString(),
        comment: doc.comment,
        amount: doc.amount,
        startDate: doc.startDate,
        endDate: doc.endDate,
        destination: doc.destination,
        data: snapshotData,
        lines: doc.lines.map((line) => ({
          name: line.name,
          employee: line.person?.name,
          quantity: line.quantity,
          price: line.unitPrice,
          total: line.totalAmount,
          comment: line.comment,
        })),
        attachments,
      },
      null,
      2,
    );
    const hash = createHash('sha256').update(content).digest('hex');
    const history = Array.isArray(doc.signatures) ? doc.signatures : [];
    await this.prisma.$transaction(async (tx) => {
      if (doc.sourceDocumentId) {
        await tx.$queryRaw`SELECT id FROM "Document" WHERE id = ${doc.sourceDocumentId} FOR UPDATE`;
        const source = await tx.document.findUniqueOrThrow({
          where: { id: doc.sourceDocumentId },
          include: { signing: true },
        });
        const basisIssues = orderBasisIssues(doc, source);
        if (basisIssues.length)
          throw new BadRequestException(basisIssues.join(' '));
      }
      const changed = await tx.document.updateMany({
        where: { id, updatedAt: doc.updatedAt, status: { in: draftStatuses } },
        data: {
          approverId,
          status: 'На подпись автора',
          stage: 1,
          rejected: false,
          submittedAt,
          signedAt: null,
          signatures: [
            ...history,
            {
              action: 'Отправлено на подпись',
              user: doc.author.name,
              role: user.role,
              date: submittedAt.toISOString(),
              approver: approver.name,
              userId: user.userId,
              route: routeUsers.map((person, index) => ({
                position: index + 1,
                userId: person.id,
                name: person.name,
                role: person.role,
                days: routeDays(index),
              })),
            },
          ] as Prisma.InputJsonValue,
        },
      });
      if (!changed.count)
        throw new BadRequestException(
          'Документ уже изменён. Обновите страницу',
        );
      await tx.documentSigning.upsert({
        where: { documentId: id },
        create: { documentId: id, content, hash },
        update: {
          content,
          hash,
          cms: null,
          verifiedAt: null,
          signerName: null,
          serialNumber: null,
        },
      });
      await tx.approvalStep.deleteMany({ where: { documentId: id } });
      await tx.approvalStep.createMany({
        data: routeIds.map((userId, index) => ({
          documentId: id,
          position: index + 1,
          userId,
          hash,
          state: 'pending',
          startedAt: index === 0 ? submittedAt : null,
          dueAt:
            index === 0 && rules[0]?.stepDays?.[0]
              ? new Date(
                  submittedAt.getTime() + rules[0].stepDays[0] * 86400000,
                )
              : null,
        })),
      });
    });
    return this.documents.findOne(id, user);
  }

  private async canTestSign(
    db: Prisma.TransactionClient,
    doc: Awaited<ReturnType<DocumentsService['findOne']>>,
    user: RequestUser,
  ) {
    const organizationId = testWorkflowOrganization();
    if (
      !organizationId ||
      doc.department.organization?.id !== organizationId ||
      doc.approverId !== user.userId ||
      !['На подпись', 'На подпись автора'].includes(doc.status)
    )
      return false;
    const person = testWorkflowPerson(organizationId);
    const account = testWorkflowAccount(organizationId);
    const people = tripPersonIds(doc);
    const [eligible, beneficiaries] = await Promise.all([
      db.document.count({
        where: {
          id: doc.id,
          approver: { ...account, id: user.userId },
          author: account,
          approvalSteps: { every: { user: account } },
          department: { organizationId },
          ...(doc.sourceDocumentId
            ? { sourceDocument: { department: { organizationId }, person } }
            : {}),
        },
      }),
      db.person.count({ where: { ...person, id: { in: people } } }),
    ]);
    return eligible === 1 && beneficiaries === people.length;
  }

  async payload(id: string, user: RequestUser) {
    const doc = await this.documents.findOne(id, user);
    const snapshot = await this.prisma.documentSigning.findUnique({
      where: { documentId: id },
    });
    if (!snapshot)
      throw new BadRequestException('Сначала отправьте документ на подпись');
    return {
      content: Buffer.from(snapshot.content).toString('base64'),
      hash: snapshot.hash,
      fileName: `document-${doc.number || id}.json`,
      cms: snapshot.cms,
      verificationConfigured: this.verifier.configured(),
      testSigningAvailable: await this.canTestSign(this.prisma, doc, user),
    };
  }

  async sign(id: string, dto: SignDocumentDto, user: RequestUser) {
    return this.applySignature(id, dto.hash, user, dto.cms);
  }

  async testSign(id: string, dto: SigningVersionDto, user: RequestUser) {
    return this.applySignature(id, dto.hash, user, null);
  }

  private async applySignature(
    id: string,
    hash: string,
    user: RequestUser,
    cms: string | null,
  ) {
    const doc = await this.documents.findOne(id, user);
    const permission = await this.documents.approvalPermission(doc, user);
    if (
      !permission.canAct ||
      !['На подпись', 'На подпись автора'].includes(doc.status) ||
      (doc.status !== 'На подпись автора' && !leaders.includes(user.role))
    )
      throw new ForbiddenException('Документ не ожидает вашей подписи');
    const snapshot = await this.prisma.documentSigning.findUnique({
      where: { documentId: id },
    });
    if (!snapshot || snapshot.hash !== hash)
      throw new BadRequestException('Версия документа изменилась');
    if (
      doc.sourceDocumentId &&
      doc.status === 'На подпись' &&
      doc.sourceDocument?.status !== 'Подписан'
    )
      throw new BadRequestException(
        'Сначала подпишите заявление во вкладке «Заявление».',
      );
    const workflowVersion = jsonFields(
      JSON.parse(snapshot.content),
    ).workflowVersion;
    if ((doc.approvalSteps?.length || 0) < 2)
      throw new BadRequestException(
        'В старом маршруте меньше двух этапов. Верните документ автору для повторной отправки руководителю подразделения и вышестоящему руководителю.',
      );
    const signer = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
      select: { name: true, person: { select: { iin: true, name: true } } },
    });
    const expectedIin = signer.person?.iin?.trim();
    if (!expectedIin || !/^\d{12}$/.test(expectedIin))
      throw new BadRequestException(
        'Для подписи привяжите учётную запись к карточке сотрудника с корректным ИИН',
      );
    if (cms === null && !(await this.canTestSign(this.prisma, doc, user)))
      throw new ForbiddenException(
        'Тестовая подпись доступна только в учебном документообороте',
      );
    const verified =
      cms === null
        ? {
            signerName: signer.person?.name || signer.name,
            serialNumber: testSignatureSerial,
          }
        : await this.verifier.verify(cms, snapshot.content, expectedIin);
    const date = new Date();
    const steps = doc.approvalSteps || [];
    const current = steps.find(
      (step) => step.userId === doc.approverId && step.state === 'pending',
    );
    if (
      steps.length &&
      (!current ||
        steps.some(
          (step) => step.position < current.position && step.state !== 'signed',
        ))
    )
      throw new BadRequestException(
        'Предыдущие этапы согласования не завершены',
      );
    const next = current
      ? steps.find(
          (step) =>
            step.position === current.position + 1 && step.state === 'pending',
        )
      : undefined;
    const history = Array.isArray(doc.signatures) ? doc.signatures : [];
    const preparingOrder =
      workflowVersion === 2 &&
      !!personnelKind(doc) &&
      !!current &&
      !!next &&
      next.position === steps.length;
    await this.prisma.$transaction(async (tx) => {
      // All actions on the pair lock the statement first to avoid races and deadlocks.
      if (
        workflowVersion === 2 &&
        (doc.sourceDocumentId || personnelKind(doc))
      ) {
        const basisId = doc.sourceDocumentId || id;
        await tx.$queryRaw`SELECT id FROM "Document" WHERE id = ${basisId} FOR UPDATE`;
      }
      if (doc.sourceDocumentId) {
        const source = await tx.document.findUniqueOrThrow({
          where: { id: doc.sourceDocumentId },
          include: { signing: true },
        });
        const basisIssues = orderBasisIssues(doc, source);
        if (basisIssues.length)
          throw new BadRequestException(basisIssues.join(' '));
        if (!next && source.status !== 'Подписан')
          throw new BadRequestException(
            'Сначала подпишите заявление во вкладке «Заявление».',
          );
      }
      if (workflowVersion === 2 && personnelKind(doc) && !next) {
        const order = await tx.document.findUnique({
          where: { sourceDocumentId: id },
          include: { approvalSteps: true },
        });
        if (
          !order ||
          order.sourceHash !== snapshot.hash ||
          order.status !== 'На подпись' ||
          !order.approvalSteps.some(
            (s) => s.position === 1 && s.state === 'signed',
          )
        )
          throw new BadRequestException(
            'Кадровик ещё не подготовил и не отправил приказ.',
          );
      }
      const account = await tx.user.findUniqueOrThrow({
        where: { id: user.userId },
        select: {
          isActive: true,
          role: true,
          person: { select: { iin: true } },
        },
      });
      if (
        !account.isActive ||
        account.role !== user.role ||
        account.person?.iin?.trim() !== expectedIin
      )
        throw new ForbiddenException(
          'Учётная запись подписанта изменилась во время проверки. Обновите документ.',
        );
      if (permission.delegationId) {
        await lockDelegations(tx);
        const fresh = await this.documents.approvalPermission(doc, user, tx);
        if (!fresh.canAct || fresh.delegationId !== permission.delegationId)
          throw new ForbiddenException(
            'Замещение больше не действует. Обновите документ',
          );
      }
      if (cms === null && !(await this.canTestSign(tx, doc, user)))
        throw new ForbiddenException('Тестовая подпись больше недоступна');
      const changed = await tx.document.updateMany({
        where: {
          id,
          status: doc.status,
          approverId: doc.approverId,
          updatedAt: doc.updatedAt,
        },
        data: {
          status: preparingOrder
            ? 'Подготовка приказа'
            : next
              ? 'На подпись'
              : 'Подписан',
          stage: next ? next.position : steps.length ? steps.length + 1 : 2,
          approverId: next?.userId || doc.approverId,
          signedAt: next ? null : date,
          signatures: [
            ...history,
            {
              action:
                verified.serialNumber === testSignatureSerial
                  ? 'Тестовая отметка подписи'
                  : 'Подписано ЭЦП',
              user: verified.signerName,
              userId: user.userId,
              ...(permission.actingFor
                ? {
                    actingFor: permission.actingFor,
                    delegationId: permission.delegationId,
                  }
                : {}),
              role: user.role,
              date: date.toISOString(),
              hash: snapshot.hash,
              step: current?.position || 1,
              ...(cms !== null ? { cms } : {}),
              content: snapshot.content,
            },
          ] as Prisma.InputJsonValue,
        },
      });
      if (!changed.count)
        throw new BadRequestException(
          'Документ уже изменён. Обновите страницу',
        );
      if (current)
        await tx.approvalStep.update({
          where: { id: current.id },
          data: {
            state: 'signed',
            actedById: user.userId,
            cms,
            signedAt: date,
            hash: snapshot.hash,
            ...verified,
          },
        });
      else if (permission.delegationId && !steps.length)
        await tx.approvalStep.create({
          data: {
            documentId: id,
            position: doc.stage || 1,
            userId: doc.approverId!,
            actedById: user.userId,
            state: 'signed',
            cms,
            signedAt: date,
            hash: snapshot.hash,
            ...verified,
          },
        });
      if (next && !preparingOrder) {
        const route = JSON.parse(snapshot.content) as {
          approvalRoute?: { position: number; days?: number | null }[];
        };
        const days = route.approvalRoute?.find(
          (step) => step.position === next.position,
        )?.days;
        await tx.approvalStep.update({
          where: { id: next.id },
          data: {
            startedAt: date,
            dueAt: days ? new Date(date.getTime() + days * 86400000) : null,
          },
        });
      }
      if (doc.sourceDocumentId && next) {
        const source = await tx.document.findUniqueOrThrow({
          where: { id: doc.sourceDocumentId },
          include: { approvalSteps: true, signing: true },
        });
        if (source.status === 'Подготовка приказа') {
          if (source.approverId !== next.userId)
            throw new BadRequestException(
              'Директор приказа должен совпадать с директором заявления.',
            );
          await tx.document.update({
            where: { id: source.id },
            data: { status: 'На подпись' },
          });
          const directorStep = source.approvalSteps.find(
            (s) => s.userId === source.approverId && s.state === 'pending',
          );
          const sourceRoute = jsonFields(JSON.parse(source.signing!.content))
            .approvalRoute as { position: number; days?: number }[];
          const days = sourceRoute?.find(
            (s) => s.position === directorStep?.position,
          )?.days;
          if (directorStep)
            await tx.approvalStep.update({
              where: { id: directorStep.id },
              data: {
                startedAt: date,
                dueAt: days ? new Date(date.getTime() + days * 86400000) : null,
              },
            });
        }
      }
      if (!next) {
        await tx.documentSigning.update({
          where: { documentId: id },
          data: { cms, verifiedAt: date, ...verified },
        });
        await completeEmployeeAdmission(tx, doc, date);
      }
    });
    return this.documents.findOne(id, user);
  }
}
