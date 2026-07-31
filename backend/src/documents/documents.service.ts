import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Document, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { CreateDocumentDto } from './dto/create-document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';
import { AdvanceDocumentDto } from './dto/advance-document.dto';
import { RejectDocumentDto } from './dto/reject-document.dto';

const DOCUMENT_INCLUDE = {
  person: true,
  branch: true,
  author: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.DocumentInclude;

type DocumentWithRelations = Prisma.DocumentGetPayload<{
  include: typeof DOCUMENT_INCLUDE;
}>;

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return DOCUMENT_INCLUDE;
  }

  findAll(filters: {
    type?: string;
    branchId?: string;
    status?: string;
  }): Promise<DocumentWithRelations[]> {
    const where: Prisma.DocumentWhereInput = {};
    if (filters.type) {
      where.type = filters.type as Prisma.EnumDocumentTypeFilter;
    }
    if (filters.branchId) {
      where.branchId = filters.branchId;
    }
    if (filters.status) {
      where.status = filters.status;
    }
    return this.prisma.document.findMany({
      where,
      include: this.include(),
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string): Promise<DocumentWithRelations> {
    const document = await this.prisma.document.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!document) {
      throw new NotFoundException(`Document with id ${id} not found`);
    }
    return document;
  }

  create(dto: CreateDocumentDto, author: RequestUser): Promise<DocumentWithRelations> {
    const { branchId, personId, ...rest } = dto;
    return this.prisma.document.create({
      data: {
        ...rest,
        branch: { connect: { id: branchId } },
        person: { connect: { id: personId } },
        author: { connect: { id: author.userId } },
        stage: dto.stage ?? 0,
        status: dto.status ?? 'Создано',
      } as Prisma.DocumentCreateInput,
      include: this.include(),
    });
  }

  async update(id: string, dto: UpdateDocumentDto): Promise<DocumentWithRelations> {
    await this.findOne(id);
    const { branchId, personId, ...rest } = dto;
    const data: Prisma.DocumentUpdateInput = { ...rest } as any;
    if (branchId) {
      data.branch = { connect: { id: branchId } };
    }
    if (personId) {
      data.person = { connect: { id: personId } };
    }
    return this.prisma.document.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  async remove(id: string): Promise<Document> {
    await this.findOne(id);
    return this.prisma.document.delete({ where: { id } });
  }

  async advance(
    id: string,
    user: RequestUser,
    dto: AdvanceDocumentDto,
  ): Promise<DocumentWithRelations> {
    const document = await this.prisma.document.findUnique({ where: { id } });
    if (!document) {
      throw new NotFoundException(`Document with id ${id} not found`);
    }

    if (document.rejected) {
      throw new BadRequestException('Cannot advance a rejected document');
    }

    if (document.status === 'Завершено') {
      throw new BadRequestException('Document is already at the final stage');
    }

    if (document.stage === 0) {
      const canAdvance =
        document.authorId === user.userId ||
        ['MANAGER', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR'].includes(user.role);
      if (!canAdvance) {
        throw new ForbiddenException(
          'Only the author or a manager can advance a document at the first stage',
        );
      }
    }

    const signatures = (document.signatures as Record<string, unknown>[]) || [];
    signatures.push({
      role: dto.role,
      user: dto.user,
      date: dto.date,
      action: dto.action,
    });

    const nextStage = document.stage + 1;
    const status = nextStage >= 3 ? 'Завершено' : document.status;

    return this.prisma.document.update({
      where: { id },
      data: {
        stage: nextStage,
        status,
        signatures: signatures as Prisma.InputJsonValue,
      },
      include: this.include(),
    });
  }

  async reject(
    id: string,
    dto: RejectDocumentDto,
  ): Promise<DocumentWithRelations> {
    const document = await this.prisma.document.findUnique({ where: { id } });
    if (!document) {
      throw new NotFoundException(`Document with id ${id} not found`);
    }

    const data = (document.data as Record<string, unknown>) || {};
    data.reason = dto.reason;

    return this.prisma.document.update({
      where: { id },
      data: {
        rejected: true,
        status: 'Отклонено',
        data: data as Prisma.InputJsonValue,
      },
      include: this.include(),
    });
  }
}
