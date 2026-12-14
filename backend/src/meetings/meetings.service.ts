import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Meeting, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';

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

  findAll(): Promise<MeetingWithRelations[]> {
    return this.prisma.meeting.findMany({
      include: this.include(),
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string): Promise<MeetingWithRelations> {
    const meeting = await this.prisma.meeting.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!meeting) {
      throw new NotFoundException(`Meeting with id ${id} not found`);
    }
    return meeting;
  }

  create(dto: CreateMeetingDto): Promise<MeetingWithRelations> {
    const { departmentId, chairId, secretaryId, ...rest } = dto;
    return this.prisma.meeting.create({
      data: {
        ...rest,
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
  ): Promise<MeetingWithRelations> {
    await this.findOne(id);
    const { departmentId, chairId, secretaryId, ...rest } = dto;
    const data: Prisma.MeetingUpdateInput = {
      ...rest,
    } as Prisma.MeetingUpdateInput;
    if (departmentId) {
      data.department = { connect: { id: departmentId } };
    }
    if (chairId) {
      data.chair = { connect: { id: chairId } };
    }
    if (secretaryId) {
      data.secretary = { connect: { id: secretaryId } };
    }
    if (dto.agenda) {
      data.agenda = dto.agenda as Prisma.InputJsonValue;
    }
    return this.prisma.meeting.update({
      where: { id },
      data,
      include: this.include(),
    });
  }

  async remove(id: string): Promise<Meeting> {
    await this.findOne(id);
    return this.prisma.meeting.delete({ where: { id } });
  }

  async approve(id: string): Promise<MeetingWithRelations> {
    await this.findOne(id);
    return this.prisma.meeting.update({
      where: { id },
      data: { status: 'Утверждено' },
      include: this.include(),
    });
  }

  async cancel(id: string): Promise<MeetingWithRelations> {
    await this.findOne(id);
    return this.prisma.meeting.update({
      where: { id },
      data: { status: 'Отменено' },
      include: this.include(),
    });
  }

  async toggleAgendaItem(
    id: string,
    index: number,
  ): Promise<MeetingWithRelations> {
    const meeting = await this.findOne(id);
    const agenda = ((meeting.agenda as AgendaItem[]) || []).slice();

    if (index < 0 || index >= agenda.length) {
      throw new BadRequestException(
        `Agenda item index ${index} is out of range`,
      );
    }

    const item = agenda[index];
    item.status = item.status === 'Выполнено' ? 'В работе' : 'Выполнено';

    return this.prisma.meeting.update({
      where: { id },
      data: {
        agenda: agenda as Prisma.InputJsonValue,
      },
      include: this.include(),
    });
  }
}
