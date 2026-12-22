import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Document, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { hasPermission } from '../auth/role-policy';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { AdvanceDocumentDto } from './dto/advance-document.dto';
import { RejectDocumentDto } from './dto/reject-document.dto';
import { DocumentLineDto } from './dto/document-line.dto';
import { DocumentAttachmentDto } from './dto/document-attachment.dto';
import { jsonFields, personnelKind } from './personnel-workflow';
import { employeeProfile } from './employee-profile';
import { employeeBirthDate } from '../common/employee-birth-date';
import {
  employeeIin,
  enbekIdentitySelect,
  withEmployeeIin,
} from '../people/employee-iin';
import {
  departmentIdsForScope,
  dataScopeForUser,
  leaderDepartmentIds,
} from '../auth/data-scope';
import {
  activeDelegationWhere,
  approvalAccess,
  approvalRoles,
  delegationInclude,
  lockDelegations,
  type ApprovalAccess,
  type ApprovalDocument,
} from './approval-access';

const DOCUMENT_INCLUDE = {
  sourceDocument: {
    select: {
      id: true,
      number: true,
      subject: true,
      status: true,
      authorId: true,
    },
  },
  personnelOrder: {
    select: {
      id: true,
      number: true,
      subject: true,
      status: true,
      authorId: true,
    },
  },
  person: true,
  department: { include: { organization: true } },
  author: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  },
  lines: {
    include: {
      person: true,
    },
    orderBy: { createdAt: 'asc' },
  },
  attachments: {
    orderBy: { createdAt: 'asc' },
  },
  approver: { select: { id: true, name: true, role: true } },
  approvalSteps: {
    select: {
      id: true,
      position: true,
      userId: true,
      actedById: true,
      actedBy: { select: { id: true, name: true } },
      state: true,
      startedAt: true,
      dueAt: true,
      signedAt: true,
      signerName: true,
      serialNumber: true,
      hash: true,
      user: { select: { name: true, role: true } },
    },
    orderBy: { position: 'asc' },
  },
  signing: {
    select: {
      hash: true,
      verifiedAt: true,
      signerName: true,
      serialNumber: true,
    },
  },
} satisfies Prisma.DocumentInclude;

type DocumentWithRelations = Prisma.DocumentGetPayload<{
  include: typeof DOCUMENT_INCLUDE;
}> & { approvalAccess?: ApprovalAccess; draftReused?: boolean };

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return DOCUMENT_INCLUDE;
  }

  draftByKey(key: string, user: RequestUser) {
    return this.prisma.document.findUnique({
      where: {
        authorId_clientDraftKey: { authorId: user.userId, clientDraftKey: key },
      },
      select: {
        id: true,
        authorId: true,
        type: true,
        status: true,
        updatedAt: true,
      },
    });
  }

  async findAll(
    filters: {
      type?: string;
      departmentId?: string;
      status?: string;
      analytics?: boolean;
    },
    user: RequestUser,
  ): Promise<DocumentWithRelations[]> {
    const access = await this.accessWhere(user);
    const where: Prisma.DocumentWhereInput = filters.analytics
      ? { AND: [access, await this.analyticsWhere(user)] }
      : access;
    if (filters.type) {
      where.type = filters.type as Prisma.EnumDocumentTypeFilter;
    }
    if (filters.departmentId) {
      where.departmentId = filters.departmentId;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    const documents = await this.prisma.document.findMany({
      where,
      include: this.include(),
      orderBy: { createdAt: 'desc' },
    });
    return this.withApprovalAccess(documents, user);
  }

  async approvalPermission(
    document: ApprovalDocument,
    user: RequestUser,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<ApprovalAccess> {
    if (
      document.approverId === user.userId ||
      !document.approverId ||
      document.status !== 'На подпись' ||
      !approvalRoles.includes(user.role)
    )
      return approvalAccess(document, user, []);
    const grants = await db.approvalDelegation.findMany({
      where: {
        ...activeDelegationWhere(),
        principalId: document.approverId,
        deputyId: user.userId,
      },
      include: delegationInclude,
    });
    return approvalAccess(document, user, grants);
  }

  private async withApprovalAccess(
    documents: DocumentWithRelations[],
    user: RequestUser,
  ) {
    const principals = [
      ...new Set(
        documents
          .filter((doc) => doc.status === 'На подпись' && doc.approverId)
          .map((doc) => doc.approverId!),
      ),
    ];
    const grants = principals.length
      ? await this.prisma.approvalDelegation.findMany({
          where: {
            ...activeDelegationWhere(),
            principalId: { in: principals },
          },
          include: delegationInclude,
        })
      : [];
    return documents.map((document) => {
      const deputy = grants.find(
        (grant) =>
          grant.principalId === document.approverId &&
          approvalAccess(
            document,
            {
              userId: grant.deputyId,
              role: grant.deputy.role,
              personId: grant.deputy.personId,
            },
            [grant],
          ).canAct,
      );
      return {
        ...this.hideSensitiveFields(document, user),
        approvalAccess: {
          ...approvalAccess(document, user, grants),
          deputy: deputy
            ? { id: deputy.deputyId, name: deputy.deputy.name }
            : undefined,
        },
      };
    });
  }

  private hideSensitiveFields(
    document: DocumentWithRelations,
    user: RequestUser,
  ): DocumentWithRelations {
    if (['ADMIN', 'HR'].includes(user.role)) return document;
    return {
      ...document,
      person: { ...document.person, iin: null },
      lines: document.lines.map((line) => ({
        ...line,
        person: line.person ? { ...line.person, iin: null } : null,
      })),
    };
  }

  async analyticsWhere(user: RequestUser): Promise<Prisma.DocumentWhereInput> {
    const ids = await leaderDepartmentIds(user, this.prisma);
    return ids === null ? {} : { departmentId: { in: [...ids] } };
  }

  async accessWhere(user: RequestUser): Promise<Prisma.DocumentWhereInput> {
    if (user.role === 'DIRECTOR') return {};
    const own: Prisma.DocumentWhereInput[] = [
      { authorId: user.userId },
      { approverId: user.userId },
      { approvalSteps: { some: { userId: user.userId } } },
      { sourceDocument: { authorId: user.userId } },
      { sourceDocument: { approvalSteps: { some: { userId: user.userId } } } },
      { personnelOrder: { authorId: user.userId } },
    ];
    if (hasPermission(user.role, 'documents:hr')) {
      own.push({
        type: { in: ['HR_CHANGE', 'LEAVE'] },
        status: { notIn: ['Черновик', 'Создано', 'На подпись автора'] },
      });
    }
    if (approvalRoles.includes(user.role)) {
      own.push({ approvalSteps: { some: { actedById: user.userId } } });
      const grants = await this.prisma.approvalDelegation.findMany({
        where: { ...activeDelegationWhere(), deputyId: user.userId },
        select: { principalId: true },
      });
      if (grants.length)
        own.push({
          status: 'На подпись',
          approverId: { in: grants.map((grant) => grant.principalId) },
        });
    }
    if (['MANAGER', 'BRANCH_DIRECTOR'].includes(user.role)) {
      const departments = await this.prisma.department.findMany({
        select: { id: true, parentId: true, organizationId: true },
      });
      const ids = departmentIdsForScope(dataScopeForUser(user), departments);
      if (ids?.length) own.push({ departmentId: { in: [...ids] } });
    }
    own.push({ person: { user: { id: user.userId } } });
    return {
      OR: own,
      AND: [
        {
          OR: [
            { status: { not: 'На подпись автора' } },
            { authorId: user.userId },
          ],
        },
      ],
    };
  }

  async findOne(id: string, user: RequestUser): Promise<DocumentWithRelations> {
    const document = await this.prisma.document.findFirst({
      where: { id, ...(await this.accessWhere(user)) },
      include: this.include(),
    });
    if (!document) {
      throw new NotFoundException(`Document with id ${id} not found`);
    }
    return (await this.withApprovalAccess([document], user))[0];
  }

  async createPersonnelOrder(
    id: string,
    user: RequestUser,
  ): Promise<DocumentWithRelations> {
    if (!hasPermission(user.role, 'documents:hr'))
      throw new ForbiddenException('Приказ создаёт кадровик.');
    await this.findOne(id, user);
    const orderId = await this.prisma.$transaction(async (tx) => {
      // Serialize creation and statement decisions; the unique relation is a second guard.
      await tx.$queryRaw`SELECT id FROM "Document" WHERE id = ${id} FOR UPDATE`;
      const source = await tx.document.findUniqueOrThrow({
        where: { id },
        include: this.include(),
      });
      const kind = personnelKind(source);
      const hrStep = source.approvalSteps.find(
        (s) =>
          s.position === source.approvalSteps.length - 1 &&
          s.state === 'signed' &&
          s.user.role === 'HR',
      );
      if (
        !kind ||
        !source.signing ||
        !hrStep ||
        !['Подготовка приказа', 'На подпись', 'Подписан'].includes(
          source.status,
        )
      )
        throw new BadRequestException(
          'Сначала кадровик должен подписать заявление.',
        );
      if (
        user.role !== 'DIRECTOR' &&
        ![hrStep.userId, hrStep.actedById].includes(user.userId)
      )
        throw new ForbiddenException(
          'Создать приказ может кадровик, обработавший заявление.',
        );
      const existing = await tx.document.findUnique({
        where: { sourceDocumentId: id },
      });
      if (existing?.sourceHash === source.signing.hash) return existing.id;
      if (
        existing &&
        !['Черновик', 'Создано', 'Отклонено'].includes(existing.status)
      )
        throw new BadRequestException(
          'Сначала верните предыдущий приказ на исправление.',
        );
      const department = await tx.department.findUniqueOrThrow({
        where: { id: source.departmentId },
        include: { organization: true },
      });
      const sourceData = jsonFields(source.data);
      const lastHire = await tx.document.findFirst({
        where: {
          personId: source.personId,
          type: 'HR_CHANGE',
          status: 'Подписан',
          signing: { verifiedAt: { not: null } },
          data: { path: ['hrKind'], equals: 'HIRE' },
        },
        orderBy: { signedAt: 'desc' },
        select: { data: true },
      });
      const employment = jsonFields(lastHire?.data);
      const date = (source.date || source.createdAt).toLocaleDateString(
        'ru-RU',
        { timeZone: 'Asia/Qyzylorda' },
      );
      const data = {
        hrKind: kind,
        leaveKind: String(sourceData.kind),
        employeeName: source.person.name,
        position: source.person.position || '',
        departmentName: department.name,
        organizationName: department.organization.name,
        city: department.organization.city || '',
        reason: `Заявление ${source.person.name} от ${date}${source.number ? ` № ${source.number}` : ''}`,
        reasonKk: `${source.person.name} ${date} күнгі өтініші`,
        positionKk:
          typeof employment.positionKk === 'string'
            ? employment.positionKk
            : '',
        contractNumber:
          typeof employment.contractNumber === 'string'
            ? employment.contractNumber
            : '',
        contractDate:
          typeof employment.contractDate === 'string'
            ? employment.contractDate
            : '',
        workPeriodStart: '',
        workPeriodEnd: '',
        language: 'both',
        templateVersion: '2',
      };
      const values = {
        subject:
          kind === 'VACATION'
            ? 'Приказ: предоставление отпуска'
            : 'Приказ: увольнение',
        comment: '',
        startDate: source.startDate,
        endDate: kind === 'VACATION' ? source.endDate : null,
        data,
        sourceHash: source.signing.hash,
        status: 'Черновик',
        rejected: false,
      };
      const order = existing
        ? await tx.document.update({
            where: { id: existing.id },
            data: { ...values, authorId: user.userId },
          })
        : await tx.document.create({
            data: {
              ...values,
              type: 'HR_CHANGE',
              sourceDocumentId: id,
              personId: source.personId,
              departmentId: source.departmentId,
              authorId: user.userId,
            },
          });
      return order.id;
    });
    return this.findOne(orderId, user);
  }

  private parseDate(value?: string | Date | null): Date | null | undefined {
    if (value === null) return null;
    if (!value) return undefined;
    if (value instanceof Date) return value;
    const date = new Date(value);
    return isNaN(date.getTime()) ? undefined : date;
  }

  private computeAmount(
    dto: CreateDocumentDto | UpdateDocumentDto,
  ): number | undefined {
    const lines = dto.lines;
    if (!lines || lines.length === 0) return dto.amount;
    return (
      lines.reduce(
        (sum, line) => sum + Math.round(this.lineTotal(line) * 100),
        0,
      ) / 100
    );
  }

  private lineTotal(line: DocumentLineDto): number {
    const quantity = line.quantity ?? 1;
    const price = line.unitPrice ?? 0;
    const total = line.totalAmount ?? quantity * price;
    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(total) ||
      total < 0 ||
      total > 1000000000 ||
      [line.unitPrice, line.totalAmount].some(
        (value) =>
          value != null &&
          Math.abs(value * 100 - Math.round(value * 100)) > 0.00001,
      )
    )
      throw new BadRequestException(
        'Проверьте количество, цену и сумму строки документа',
      );
    if (
      line.unitPrice != null &&
      line.totalAmount != null &&
      Math.round(quantity * price * 100) !== Math.round(total * 100)
    )
      throw new BadRequestException(
        'Сумма строки не совпадает с количеством и ценой',
      );
    return Math.round(total * 100) / 100;
  }

  private validateAmount(type: string, amount: number | undefined | null) {
    if (type === 'ADVANCE' && !(Number(amount) > 0))
      throw new BadRequestException('Сумма аванса должна быть больше нуля');
    if (
      amount != null &&
      (!Number.isFinite(amount) ||
        amount < 0 ||
        amount > 1000000000 ||
        Math.abs(amount * 100 - Math.round(amount * 100)) > 0.00001)
    )
      throw new BadRequestException(
        'Сумма документа должна быть неотрицательной, не более 1 млрд и с точностью до тиынов',
      );
  }

  private lineData(
    line: DocumentLineDto,
  ): Prisma.DocumentLineCreateWithoutDocumentInput {
    const total = this.lineTotal(line);
    return {
      lineType: line.lineType || 'ITEM',
      name: line.name || '',
      quantity: line.quantity ?? 1,
      unitPrice: line.unitPrice,
      totalAmount: total,
      comment: line.comment,
      person: line.personId ? { connect: { id: line.personId } } : undefined,
    };
  }

  private attachmentData(
    attachment: DocumentAttachmentDto,
  ): Prisma.DocumentAttachmentCreateWithoutDocumentInput {
    return {
      originalName: attachment.originalName || attachment.fileName || 'file',
      fileName: attachment.fileName,
      path: attachment.path,
      mimeType: attachment.mimeType,
      size: attachment.size,
    };
  }

  async create(
    dto: CreateDocumentDto,
    author: RequestUser,
  ): Promise<DocumentWithRelations> {
    if (dto.newEmployee) return this.createHireDraft(dto, author);
    if (dto.type === 'HR_CHANGE' && !hasPermission(author.role, 'documents:hr'))
      throw new ForbiddenException(
        'Создавать кадровые приказы могут только кадровик и генеральный директор',
      );
    const {
      departmentId,
      personId,
      lines,
      attachments,
      newEmployee: _newEmployee,
      ...rest
    } = dto;
    void _newEmployee;
    const person = await this.prisma.person.findUnique({
      where: { id: personId },
      include: { user: { select: { id: true } } },
    });
    if (
      !person ||
      (person.departmentId !== departmentId &&
        !(
          dto.type === 'HR_CHANGE' &&
          jsonFields(dto.data).hrKind === 'HIRE' &&
          !person.departmentId
        ))
    )
      throw new BadRequestException('Проверьте сотрудника и подразделение');
    if (['MANAGER', 'BRANCH_DIRECTOR'].includes(author.role)) {
      const departments = await this.prisma.department.findMany({
        select: { id: true, parentId: true, organizationId: true },
      });
      const allowedIds = departmentIdsForScope(
        dataScopeForUser(author),
        departments,
      );
      if (!allowedIds?.includes(departmentId))
        throw new ForbiddenException(
          'Документ можно создать только в своём подразделении',
        );
    }
    if (author.role === 'NONE' && person.user?.id !== author.userId)
      throw new ForbiddenException('Можно создать документ только для себя');
    if (
      dto.startDate &&
      dto.endDate &&
      new Date(dto.endDate) < new Date(dto.startDate)
    )
      throw new BadRequestException('Проверьте даты документа');
    const amount = this.computeAmount(dto);
    this.validateAmount(dto.type, amount);
    const existingDraft = () =>
      this.prisma.document.findUnique({
        where: {
          authorId_clientDraftKey: {
            authorId: author.userId,
            clientDraftKey: dto.clientDraftKey!,
          },
        },
        include: this.include(),
      });
    if (dto.clientDraftKey) {
      const previous = await existingDraft();
      if (previous)
        return {
          ...this.hideSensitiveFields(previous, author),
          draftReused: true,
        };
    }
    try {
      return await this.prisma.document.create({
        data: {
          ...rest,
          amount,
          date: this.parseDate(dto.date),
          startDate: this.parseDate(dto.startDate),
          endDate: this.parseDate(dto.endDate),
          department: { connect: { id: departmentId } },
          person: { connect: { id: personId } },
          author: { connect: { id: author.userId } },
          stage: 0,
          rejected: false,
          status: 'Черновик',
          lines: lines?.length
            ? { create: lines.map((line) => this.lineData(line)) }
            : undefined,
          attachments: attachments?.length
            ? { create: attachments.map((a) => this.attachmentData(a)) }
            : undefined,
        } as Prisma.DocumentCreateInput,
        include: this.include(),
      });
    } catch (error) {
      if (
        dto.clientDraftKey &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const previous = await existingDraft();
        if (previous)
          return {
            ...this.hideSensitiveFields(previous, author),
            draftReused: true,
          };
      }
      throw error;
    }
  }

  private async createHireDraft(
    dto: CreateDocumentDto,
    author: RequestUser,
  ): Promise<DocumentWithRelations> {
    if (!hasPermission(author.role, 'documents:hr'))
      throw new ForbiddenException(
        'Приём оформляет кадровик или генеральный директор.',
      );
    if (
      dto.type !== 'HR_CHANGE' ||
      jsonFields(dto.data).hrKind !== 'HIRE' ||
      !dto.clientDraftKey
    )
      throw new BadRequestException(
        'Новый сотрудник создаётся только вместе с приказом о приёме.',
      );
    const employee = dto.newEmployee!;
    const name = employee.name.trim();
    if (name.length < 2)
      throw new BadRequestException('Укажите ФИО сотрудника.');
    if (employee.birthDate && new Date(employee.birthDate) > new Date())
      throw new BadRequestException('Дата рождения не может быть в будущем.');
    const profile = employeeProfile(employee);
    if (!profile.valid)
      throw new BadRequestException(
        'Проверьте дату рождения и контактные данные сотрудника.',
      );
    const draft = await this.prisma.$transaction(async (tx) => {
      // Serialize retries and concurrent creation by IIN without merging namesakes.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${employee.iin}))`;
      const previous = await tx.document.findUnique({
        where: {
          authorId_clientDraftKey: {
            authorId: author.userId,
            clientDraftKey: dto.clientDraftKey!,
          },
        },
        include: this.include(),
      });
      if (previous) return previous;
      if (await tx.person.findFirst({ where: { iin: employee.iin } }))
        throw new ConflictException(
          'Сотрудник с таким ИИН уже есть. Выберите его из списка.',
        );
      const person = await tx.person.create({
        data: {
          name,
          iin: employee.iin,
          position:
            typeof dto.data?.position === 'string' ? dto.data.position : '',
          departmentId: dto.departmentId,
          hireRequired: true,
          dossier: { create: profile.data },
        },
      });
      return tx.document.create({
        data: {
          type: 'HR_CHANGE',
          clientDraftKey: dto.clientDraftKey,
          personId: person.id,
          departmentId: dto.departmentId,
          authorId: author.userId,
          number: dto.number,
          date: this.parseDate(dto.date),
          startDate: this.parseDate(dto.startDate),
          subject: dto.subject,
          comment: dto.comment,
          status: 'Черновик',
          data: {
            ...dto.data,
            employeeProfile: { ...profile.data },
            employeeIin: employee.iin,
          },
        },
        include: this.include(),
      });
    });
    return draft;
  }

  async hireCandidates(user: RequestUser) {
    if (!hasPermission(user.role, 'documents:hr'))
      throw new ForbiddenException();
    const candidates = await this.prisma.person.findMany({
      where: { hireRequired: true, status: { not: 'fired' } },
      select: {
        id: true,
        name: true,
        iin: true,
        position: true,
        departmentId: true,
        department: { select: { name: true, organizationId: true } },
        enbekContracts: enbekIdentitySelect,
        documents: {
          where: {
            type: 'HR_CHANGE',
            data: { path: ['hrKind'], equals: 'HIRE' },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, status: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return candidates.map(withEmployeeIin);
  }

  async hireProfile(personId: string, user: RequestUser) {
    if (!hasPermission(user.role, 'documents:hr'))
      throw new ForbiddenException();
    const person = await this.prisma.person.findUnique({
      where: { id: personId },
      select: {
        iin: true,
        department: { select: { organizationId: true } },
        enbekContracts: enbekIdentitySelect,
        dossier: {
          select: {
            birthDate: true,
            birthPlace: true,
            citizenship: true,
            marital: true,
            address: true,
            phone: true,
            email: true,
          },
        },
      },
    });
    if (!person) return null;
    const birthDate = employeeBirthDate(
      person.dossier?.birthDate,
      employeeIin(person),
    );
    return person.dossier || birthDate
      ? { ...person.dossier, birthDate }
      : null;
  }

  async update(
    id: string,
    dto: UpdateDocumentDto,
    user: RequestUser,
  ): Promise<DocumentWithRelations> {
    const {
      departmentId,
      personId,
      lines,
      attachments,
      expectedUpdatedAt,
      ...rest
    } = dto;
    const document = await this.findOne(id, user);
    if (
      document.type === 'HR_CHANGE' &&
      !hasPermission(user.role, 'documents:hr')
    )
      throw new ForbiddenException(
        'Редактировать кадровые приказы могут только кадровик и генеральный директор',
      );
    if (
      document.authorId !== user.userId ||
      !['Создано', 'Черновик', 'Отклонено'].includes(document.status)
    )
      throw new ForbiddenException('Редактировать можно только свой черновик');
    if (
      expectedUpdatedAt &&
      new Date(expectedUpdatedAt).getTime() !== document.updatedAt.getTime()
    )
      throw new ConflictException(
        'Черновик уже изменён в другой вкладке. Откройте актуальную версию.',
      );
    if (
      dto.status !== undefined ||
      dto.stage !== undefined ||
      dto.rejected !== undefined ||
      dto.type !== undefined ||
      dto.personId !== undefined ||
      dto.departmentId !== undefined
    )
      throw new BadRequestException(
        'Статус и участники изменяются через процесс согласования',
      );
    const start =
      dto.startDate === undefined ? document.startDate : dto.startDate;
    const end = dto.endDate === undefined ? document.endDate : dto.endDate;
    if (start && end && new Date(end) < new Date(start))
      throw new BadRequestException('Проверьте даты документа');
    const nextAmount = this.computeAmount(dto);
    this.validateAmount(
      document.type,
      nextAmount === undefined ? document.amount : nextAmount,
    );

    const data: Prisma.DocumentUpdateInput = {
      ...rest,
    } as Prisma.DocumentUpdateInput;

    if (dto.date !== undefined) data.date = this.parseDate(dto.date);
    if (dto.startDate !== undefined)
      data.startDate = this.parseDate(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = this.parseDate(dto.endDate);
    if (lines) {
      data.amount = this.computeAmount(dto);
      data.lines = {
        deleteMany: {},
        create: lines.map((line) => this.lineData(line)),
      };
    }
    if (attachments) {
      data.attachments = {
        deleteMany: {},
        create: attachments.map((a) => this.attachmentData(a)),
      };
    }
    if (departmentId) {
      data.department = { connect: { id: departmentId } };
    }
    if (personId) {
      data.person = { connect: { id: personId } };
    }

    try {
      return await this.prisma.document.update({
        where: {
          id,
          updatedAt: document.updatedAt,
          status: { in: ['Создано', 'Черновик', 'Отклонено'] },
        },
        data,
        include: this.include(),
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new ConflictException(
          'Черновик уже изменён в другой вкладке. Откройте актуальную версию.',
        );
      throw error;
    }
  }

  async remove(id: string, user: RequestUser): Promise<Document> {
    const document = await this.findOne(id, user);
    if (
      document.authorId !== user.userId ||
      !['Черновик', 'Создано'].includes(document.status)
    )
      throw new ForbiddenException('Удалить можно только свой черновик');
    return this.prisma.document.delete({
      where: {
        id,
        updatedAt: document.updatedAt,
        status: { in: ['Черновик', 'Создано'] },
      },
    });
  }

  advance(
    id: string,
    user: RequestUser,
    dto: AdvanceDocumentDto,
  ): Promise<DocumentWithRelations> {
    void id;
    void user;
    void dto;
    return Promise.reject(
      new BadRequestException(
        'Используйте отправку на подпись и подписание ЭЦП',
      ),
    );
  }

  async reject(
    id: string,
    dto: RejectDocumentDto,
    user: RequestUser,
  ): Promise<DocumentWithRelations> {
    const document = await this.findOne(id, user);
    const permission = await this.approvalPermission(document, user);
    const directorVeto =
      user.role === 'DIRECTOR' && document.status === 'На подпись';
    if (!permission.canAct && !directorVeto)
      throw new ForbiddenException('Документ не ожидает вашей подписи');
    const reason = dto.reason.trim();
    if (!reason || reason.length > 2000)
      throw new BadRequestException(
        'Укажите причину отклонения до 2000 символов',
      );
    const data =
      document.data &&
      typeof document.data === 'object' &&
      !Array.isArray(document.data)
        ? document.data
        : {};
    const signatures = Array.isArray(document.signatures)
      ? document.signatures
      : [];
    const actor = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
      select: { name: true },
    });
    await this.prisma.$transaction(async (tx) => {
      const basisId = document.sourceDocumentId || document.id;
      await tx.$queryRaw`SELECT id FROM "Document" WHERE id = ${basisId} FOR UPDATE`;
      if (permission.delegationId) {
        await lockDelegations(tx);
        const fresh = await this.approvalPermission(document, user, tx);
        if (!fresh.canAct || fresh.delegationId !== permission.delegationId)
          throw new ForbiddenException(
            'Замещение больше не действует. Обновите документ',
          );
      }
      const changed = await tx.document.updateMany({
        where: { id, status: 'На подпись', updatedAt: document.updatedAt },
        data: {
          rejected: true,
          status: dto.decision === 'reject' ? 'Отказано' : 'Отклонено',
          data: {
            ...data,
            ...(document.type === 'HR_CHANGE'
              ? { rejectionReason: reason }
              : { reason }),
          },
          signatures: [
            ...signatures,
            {
              user: actor.name,
              userId: user.userId,
              ...(permission.actingFor
                ? {
                    actingFor: permission.actingFor,
                    delegationId: permission.delegationId,
                  }
                : {}),
              step:
                document.approvalSteps?.find(
                  (step) =>
                    step.userId === document.approverId &&
                    step.state === 'pending',
                )?.position || document.stage,
              role: user.role,
              action:
                dto.decision === 'return'
                  ? 'Возвращено на исправление'
                  : 'Отклонено',
              date: new Date().toISOString(),
              reason,
            },
          ] as Prisma.InputJsonValue,
        },
      });
      if (!changed.count)
        throw new BadRequestException(
          'Документ уже изменён. Обновите страницу',
        );
      if (document.sourceDocumentId) {
        // A returned order does not invalidate statement signatures; pause its director task.
        await tx.document.updateMany({
          where: { id: document.sourceDocumentId, status: 'На подпись' },
          data: {
            status:
              dto.decision === 'reject' ? 'Отказано' : 'Подготовка приказа',
            rejected: dto.decision === 'reject',
          },
        });
        await tx.approvalStep.updateMany({
          where: { documentId: document.sourceDocumentId, state: 'pending' },
          data: { startedAt: null, dueAt: null },
        });
      } else {
        await tx.document.updateMany({
          where: {
            sourceDocumentId: id,
            status: { notIn: ['Подписан', 'Завершено'] },
          },
          data: {
            status: dto.decision === 'reject' ? 'Отказано' : 'Отклонено',
            rejected: true,
          },
        });
      }
      await tx.approvalStep.updateMany({
        where: {
          documentId: id,
          userId: document.approverId!,
          state: 'pending',
        },
        data: { state: 'rejected', actedById: user.userId },
      });
      if (permission.delegationId && !document.approvalSteps?.length)
        await tx.approvalStep.create({
          data: {
            documentId: id,
            position: document.stage || 1,
            userId: document.approverId!,
            actedById: user.userId,
            state: 'rejected',
          },
        });
    });
    return this.findOne(id, user);
  }
}
