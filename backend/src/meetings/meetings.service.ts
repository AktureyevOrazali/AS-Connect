import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Meeting, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { leaderDepartmentIds } from '../auth/data-scope';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

const MEETING_INCLUDE = {
  department: true,
  chair: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  },
  secretary: {
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.MeetingInclude;

type MeetingWithRelations = Prisma.MeetingGetPayload<{
  include: typeof MEETING_INCLUDE;
}>;

interface AgendaItem {
  title?: string;
  status?: string;
  [key: string]: unknown;
}

@Injectable()
export class MeetingsService {
  constructor(private readonly prisma: PrismaService) {}

  private include() {
    return MEETING_INCLUDE;
  }

  private async scope(user: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    return ids === null ? {} : { departmentId: { in: [...ids] } };
  }

  private assertDepartment(
    departmentId: string,
    scope: Awaited<ReturnType<MeetingsService['scope']>>,
  ) {
    if (scope.departmentId && !scope.departmentId.in.includes(departmentId))
      throw new ForbiddenException('Подразделение вне вашей области');
  }

  async findAll(user: RequestUser): Promise<MeetingWithRelations[]> {
    return this.prisma.meeting.findMany({
      where: await this.scope(user),
      include: this.include(),
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string, user: RequestUser): Promise<MeetingWithRelations> {
    const meeting = await this.prisma.meeting.findUnique({
      where: { id, ...(await this.scope(user)) },
      include: this.include(),
    });
    if (!meeting) {
      throw new NotFoundException(`Meeting with id ${id} not found`);
    }
    return meeting;
  }

  async create(
    dto: CreateMeetingDto,
    user: RequestUser,
  ): Promise<MeetingWithRelations> {
    const { departmentId, chairId, secretaryId, date, ...rest } = dto;
    this.assertDepartment(departmentId, await this.scope(user));
    return this.prisma.meeting.create({
      data: {
        ...rest,
        date: new Date(date),
        status: dto.status ?? 'Черновик',
        department: { connect: { id: departmentId } },
        chair: { connect: { id: chairId } },
        secretary: { connect: { id: secretaryId } },
        agenda: (dto.agenda ?? []) as Prisma.InputJsonValue,
      },
      include: this.include(),
    });
  }

  async update(
    id: string,
    dto: UpdateMeetingDto,
    user: RequestUser,
  ): Promise<MeetingWithRelations> {
    const scope = await this.scope(user);
    const { departmentId, chairId, secretaryId, date, agenda, ...rest } = dto;
    const data: Prisma.MeetingUpdateInput = {
      ...rest,
      ...(date ? { date: new Date(date) } : {}),
    };
    if (departmentId) {
      this.assertDepartment(departmentId, scope);
      data.department = { connect: { id: departmentId } };
    }
    if (chairId) {
      data.chair = { connect: { id: chairId } };
    }
    if (secretaryId) {
      data.secretary = { connect: { id: secretaryId } };
    }
    if (agenda) {
      data.agenda = agenda as Prisma.InputJsonValue;
    }
    return this.prisma.meeting.update({
      where: { id, ...scope },
      data,
      include: this.include(),
    });
  }

  async remove(id: string, user: RequestUser): Promise<Meeting> {
    return this.prisma.meeting.delete({
      where: { id, ...(await this.scope(user)) },
    });
  }

  async approve(id: string, user: RequestUser): Promise<MeetingWithRelations> {
    return this.prisma.meeting.update({
      where: { id, ...(await this.scope(user)) },
      data: { status: 'Утверждено' },
      include: this.include(),
    });
  }

  async cancel(id: string, user: RequestUser): Promise<MeetingWithRelations> {
    return this.prisma.meeting.update({
      where: { id, ...(await this.scope(user)) },
      data: { status: 'Отменено' },
      include: this.include(),
    });
  }

  async toggleAgendaItem(
    id: string,
    index: number,
    user: RequestUser,
  ): Promise<MeetingWithRelations> {
    const meeting = await this.findOne(id, user);
    const agenda = Array.isArray(meeting.agenda)
      ? ([...meeting.agenda] as AgendaItem[])
      : [];

    if (
      !agenda[index] ||
      typeof agenda[index] !== 'object' ||
      Array.isArray(agenda[index])
    ) {
      throw new BadRequestException(
        `Agenda item index ${index} is out of range`,
      );
    }

    const item = agenda[index];
    item.status = item.status === 'Выполнено' ? 'В работе' : 'Выполнено';

    return this.prisma.meeting.update({
      where: { id, ...(await this.scope(user)) },
      data: {
        agenda: agenda as Prisma.InputJsonValue,
      },
      include: this.include(),
    });
  }
}
