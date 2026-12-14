import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { CommunityMessageType, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import {
  CreateChannelDto,
  CreateMessageDto,
  ReactionDto,
  PublishersDto,
} from './dto';
import { hasPermission } from '../auth/role-policy';
import { leaderDepartmentIds } from '../auth/data-scope';
import { createHash } from 'crypto';
import { stat } from 'fs/promises';
import { join } from 'path';
import { uploadsRoot } from '../common/paths';
import { birthdayToday, companyDay } from './employee-events';
import { employeeIin, enbekIdentitySelect } from '../people/employee-iin';

function activeEmployee(day: string): Prisma.PersonWhereInput {
  return {
    status: 'active',
    hireRequired: false,
    OR: [
      { admission: null },
      {
        admission: {
          document: {
            status: 'Подписан',
            startDate: { lte: new Date(`${day}T23:59:59.999+05:00`) },
          },
        },
      },
    ],
  };
}

const messageInclude = {
  author: { select: { id: true, name: true, role: true, personId: true } },
  reactions: { include: { user: { select: { id: true, name: true } } } },
  attachments: true,
  _count: { select: { replies: true } },
} satisfies Prisma.CommunityMessageInclude;

export const birthdayAuthorId = 'community-birthday-author';

export function directChatId(sortedMemberIds: string[]) {
  return `dm-${createHash('sha256').update(JSON.stringify(sortedMemberIds)).digest('hex')}`;
}

@Injectable()
export class CommunityService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    // Also supports a fresh installation without seeded community data.
    const news = await this.prisma.communityChannel.findFirst({
      where: { isNews: true, allowedRoles: { isEmpty: true } },
    });
    if (!news)
      await this.prisma.communityChannel.upsert({
        where: { id: 'company-news' },
        create: {
          id: 'company-news',
          name: 'Новости компании',
          type: 'GLOBAL',
          isNews: true,
          allowedRoles: [],
        },
        update: {},
      });
    const broadcasts: { id: string; name: string; roles: UserRole[] }[] = [
      {
        id: 'leadership',
        name: 'Руководство',
        roles: [UserRole.DIRECTOR, UserRole.DEPUTY],
      },
      {
        id: 'branches',
        name: 'Директоры филиалов',
        roles: [UserRole.BRANCH_DIRECTOR],
      },
      {
        id: 'managers',
        name: 'Руководители отделов',
        roles: [UserRole.MANAGER],
      },
      { id: 'accounting', name: 'Бухгалтерия', roles: [UserRole.ACCOUNTING] },
      { id: 'hr', name: 'HR', roles: [UserRole.HR] },
      { id: 'employees', name: 'Сотрудники', roles: [UserRole.NONE] },
    ];
    for (const broadcast of broadcasts) {
      await this.prisma.communityChannel.upsert({
        where: { id: `broadcast-${broadcast.id}` },
        create: {
          id: `broadcast-${broadcast.id}`,
          name: broadcast.name,
          type: 'GLOBAL',
          isNews: true,
          allowedRoles: [
            ...new Set([
              UserRole.DIRECTOR,
              UserRole.DEPUTY,
              ...broadcast.roles,
            ]),
          ],
        },
        update: {},
      });
    }
  }

  async findChannels(user: RequestUser) {
    const channels = await this.prisma.communityChannel.findMany({
      where: {
        OR: [
          { type: 'CHAT', memberIds: { has: user.userId } },
          {
            type: { not: 'CHAT' },
            OR: [
              { allowedRoles: { isEmpty: true } },
              { allowedRoles: { has: user.role } },
            ],
          },
        ],
      },
      include: {
        messages: {
          where: { parentId: null },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: {
            id: true,
            authorId: true,
            text: true,
            type: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ isNews: 'desc' }, { updatedAt: 'desc' }],
    });
    const ids = [...new Set(channels.flatMap((channel) => channel.memberIds))];
    const members = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true },
        })
      : [];
    return channels.map((channel) => ({
      ...channel,
      members: members.filter((member) =>
        channel.memberIds.includes(member.id),
      ),
      canPublish:
        !channel.isNews ||
        hasPermission(user.role, 'community:manage') ||
        channel.publisherIds.includes(user.userId),
    }));
  }

  async newcomers(user?: RequestUser) {
    void user;
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const admissions = await this.prisma.employeeAdmission.findMany({
      where: {
        person: { status: 'active', hireRequired: false },
        document: {
          status: 'Подписан',
          startDate: {
            gte: since,
            lte: new Date(`${companyDay()}T23:59:59.999+05:00`),
          },
        },
      },
      select: {
        personId: true,
        admittedAt: true,
        document: { select: { startDate: true } },
        person: {
          select: {
            name: true,
            position: true,
            department: { select: { name: true } },
          },
        },
      },
      orderBy: [{ admittedAt: 'desc' }, { personId: 'desc' }],
      take: 8,
    });
    return admissions.map(({ person, document, personId, admittedAt }) => ({
      id: personId,
      personId,
      name: person.name,
      createdAt: (document.startDate || admittedAt).toISOString(),
      position: person.position,
      department: person.department?.name || null,
    }));
  }

  async birthdayRecipients() {
    const now = new Date();
    const date = companyDay(now);
    const monthDay = date.slice(5);
    const iinDate = { contains: monthDay.replace('-', '') };
    const people = await this.prisma.person.findMany({
      where: {
        AND: [
          activeEmployee(date),
          { user: { is: { isActive: true } } },
          {
            OR: [
              { dossier: { birthDate: { endsWith: `-${monthDay}` } } },
              { iin: iinDate },
              { enbekContracts: { some: { employeeIin: iinDate } } },
            ],
          },
        ],
      },
      select: {
        id: true,
        name: true,
        user: { select: { id: true } },
        iin: true,
        enbekContracts: enbekIdentitySelect,
        dossier: { select: { birthDate: true } },
        department: { select: { organizationId: true } },
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return {
      date,
      people: people
        .flatMap((p) =>
          p.user &&
          birthdayToday(p.dossier?.birthDate ?? null, now, employeeIin(p))
            ? [{ personId: p.id, name: p.name, userId: p.user.id }]
            : [],
        ),
    };
  }

  async employeeEvents(user: RequestUser) {
    if (!user.personId) return { welcome: false, birthday: null };
    const now = new Date();
    const day = companyDay(now);
    const person = await this.prisma.person.findFirst({
      where: {
        ...activeEmployee(day),
        id: user.personId,
      },
      select: {
        welcomeSeenAt: true,
        birthdaySeenOn: true,
        iin: true,
        enbekContracts: enbekIdentitySelect,
        dossier: { select: { birthDate: true } },
        department: { select: { organizationId: true } },
      },
    });
    return {
      welcome: !!person && !person.welcomeSeenAt,
      birthday:
        person &&
        person.birthdaySeenOn !== day &&
        birthdayToday(
          person.dossier?.birthDate ?? null,
          now,
          employeeIin(person),
        )
          ? day
          : null,
    };
  }

  async acknowledgeWelcome(user: RequestUser) {
    if (!user.personId) throw new ForbiddenException();
    const now = new Date();
    await this.prisma.person.updateMany({
      where: {
        ...activeEmployee(companyDay(now)),
        id: user.personId,
        welcomeSeenAt: null,
      },
      data: { welcomeSeenAt: now },
    });
    return { ok: true };
  }

  async acknowledgeBirthday(day: string, user: RequestUser) {
    if (!user.personId) throw new ForbiddenException();
    if ((await this.employeeEvents(user)).birthday === day) {
      await this.prisma.person.updateMany({
        where: {
          id: user.personId,
          OR: [{ birthdaySeenOn: null }, { birthdaySeenOn: { lt: day } }],
        },
        data: { birthdaySeenOn: day },
      });
    }
    return { ok: true };
  }

  async directory(user?: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(ids === null ? {} : { person: { departmentId: { in: [...ids] } } }),
      },
      select: {
        id: true,
        name: true,
        role: true,
        personId: true,
        person: {
          select: {
            department: {
              select: { organization: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return users.map(({ person, ...user }) => ({
      ...user,
      organization: person?.department?.organization || null,
    }));
  }

  async chatContacts(userId: string) {
    const accounts = await this.prisma.user.findMany({
      where: { isActive: true, id: { not: userId } },
      select: {
        id: true,
        name: true,
        person: {
          select: {
            department: {
              select: { organization: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return accounts.map(({ id, name, person }) => ({
      id,
      name,
      organization: person?.department?.organization ?? null,
    }));
  }

  async createChannel(dto: CreateChannelDto, user: RequestUser) {
    const name = dto.name.trim();
    if (!name || name.length > 100)
      throw new BadRequestException('Название: от 1 до 100 символов');
    if (dto.type !== 'CHAT' && !hasPermission(user.role, 'community:manage'))
      throw new ForbiddenException('Недостаточно прав');
    const memberIds =
      dto.type === 'CHAT'
        ? [...new Set([user.userId, ...(dto.memberIds ?? [])])].sort()
        : [];
    if (dto.type === 'CHAT') {
      if (memberIds.length < 2)
        throw new BadRequestException('Выберите собеседника');
      const count = await this.prisma.user.count({
        where: { id: { in: memberIds }, isActive: true },
      });
      if (count !== memberIds.length)
        throw new BadRequestException('Участник недоступен');
      if (memberIds.length === 2) {
        const id = directChatId(memberIds);
        return this.prisma.communityChannel.upsert({
          where: { id },
          create: {
            id,
            name,
            type: 'CHAT',
            memberIds,
            allowedRoles: [],
            createdById: user.userId,
          },
          update: {},
        });
      }
    }
    return this.prisma.communityChannel.create({
      data: {
        name,
        icon: dto.icon,
        type: dto.type,
        branchCode: dto.branchCode,
        allowedRoles: dto.type === 'CHAT' ? [] : (dto.allowedRoles ?? []),
        memberIds,
        createdById: user.userId,
      },
    });
  }

  async updatePublishers(id: string, dto: PublishersDto, user: RequestUser) {
    if (!['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user.role))
      throw new ForbiddenException('Недостаточно прав');
    const channel = await this.assertChannelAccess(id, user);
    if (!channel.isNews)
      throw new BadRequestException('Это не новостной канал');
    const publisherIds = [...new Set(dto.publisherIds)];
    const count = await this.prisma.user.count({
      where: { id: { in: publisherIds }, isActive: true },
    });
    if (count !== publisherIds.length)
      throw new BadRequestException('Пользователь недоступен');
    return this.prisma.communityChannel.update({
      where: { id },
      data: { publisherIds },
    });
  }

  async deleteChannel(id: string, user: RequestUser) {
    const channel = await this.assertChannelAccess(id, user);
    if (channel.isNews)
      throw new ForbiddenException('Новостной канал нельзя удалить');
    if (
      channel.createdById !== user.userId &&
      !hasPermission(user.role, 'community:manage')
    )
      throw new ForbiddenException('Недостаточно прав');
    await this.prisma.communityChannel.delete({ where: { id } });
    return { id, deleted: true };
  }

  async assertChannelAccess(channelId: string, user: RequestUser) {
    const channel = await this.prisma.communityChannel.findUnique({
      where: { id: channelId },
    });
    if (!channel) throw new NotFoundException('Чат не найден');
    if (channel.type === 'CHAT' && !channel.memberIds.includes(user.userId))
      throw new ForbiddenException('Нет доступа к чату');
    if (
      channel.allowedRoles.length &&
      !channel.allowedRoles.includes(user.role)
    )
      throw new ForbiddenException('Нет доступа к каналу');
    return channel;
  }

  async findMessages(channelId: string, user: RequestUser, before?: string) {
    await this.assertChannelAccess(channelId, user);
    if (before) {
      const cursor = await this.prisma.communityMessage.findUnique({
        where: { id: before },
        select: { channelId: true, parentId: true },
      });
      if (!cursor || cursor.channelId !== channelId || cursor.parentId)
        throw new BadRequestException('Неверная страница сообщений');
    }
    const messages = await this.prisma.communityMessage.findMany({
      where: { channelId, parentId: null },
      include: messageInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
    });
    return messages.reverse();
  }

  async findComments(id: string, user: RequestUser) {
    const parent = await this.prisma.communityMessage.findUnique({
      where: { id },
    });
    if (!parent || parent.parentId)
      throw new NotFoundException('Публикация не найдена');
    await this.assertChannelAccess(parent.channelId, user);
    return this.prisma.communityMessage.findMany({
      where: { parentId: id },
      include: messageInclude,
      orderBy: { createdAt: 'asc' },
      take: 500,
    });
  }

  async createMessage(
    channelId: string,
    author: RequestUser,
    dto: CreateMessageDto,
  ) {
    const channel = await this.assertChannelAccess(channelId, author);
    if (dto.parentId) {
      const parent = await this.prisma.communityMessage.findUnique({
        where: { id: dto.parentId },
      });
      if (
        !channel.isNews ||
        !parent ||
        parent.channelId !== channelId ||
        parent.parentId
      )
        throw new BadRequestException('Нельзя ответить на эту публикацию');
    } else if (
      channel.isNews &&
      !hasPermission(author.role, 'community:manage') &&
      !channel.publisherIds.includes(author.userId)
    ) {
      throw new ForbiddenException(
        'Публиковать новости могут только руководители и назначенные авторы',
      );
    }
    if (!dto.text?.trim() && !dto.contentUrl && !dto.attachments?.length)
      throw new BadRequestException('Сообщение пустое');
    for (const attachment of dto.attachments ?? []) {
      if (
        !/^\/uploads\/community\/[a-f0-9-]+\.[a-z0-9]+$/i.test(attachment.path)
      )
        throw new BadRequestException('Некорректное вложение');
    }
    if (
      dto.type === CommunityMessageType.VOICE &&
      !dto.contentUrl?.startsWith('/uploads/community/')
    )
      throw new BadRequestException('Некорректное голосовое сообщение');
    const attachments: Prisma.CommunityMessageAttachmentCreateWithoutMessageInput[] =
      [];
    for (const attachment of dto.attachments ?? []) {
      if (attachment.path !== `/uploads/community/${attachment.fileName}`)
        throw new BadRequestException('Некорректное вложение');
      const uploaded = await this.attachableFile(attachment.fileName, author);
      attachments.push({
        fileName: attachment.fileName,
        path: attachment.path,
        originalName: uploaded?.originalName || attachment.originalName,
        mimeType: uploaded?.mimeType || attachment.mimeType,
        size: uploaded?.size ?? attachment.size,
      });
    }
    let contentMimeType = dto.mimeType;
    if (dto.contentUrl?.startsWith('/uploads/')) {
      const fileName = dto.contentUrl.slice('/uploads/community/'.length);
      if (dto.contentUrl !== `/uploads/community/${fileName}`)
        throw new BadRequestException('Некорректное вложение');
      const uploaded = await this.attachableFile(fileName, author);
      contentMimeType = uploaded?.mimeType || contentMimeType;
      if (
        dto.type === CommunityMessageType.VOICE &&
        !contentMimeType?.startsWith('audio/')
      )
        throw new BadRequestException(
          'Голосовое сообщение должно содержать аудиофайл',
        );
    }
    const data: Prisma.CommunityMessageCreateInput = {
      channel: { connect: { id: channelId } },
      author: { connect: { id: author.userId } },
      type: dto.type,
      text: dto.text?.trim(),
      contentUrl: dto.contentUrl,
      duration: dto.duration,
      mimeType: contentMimeType,
      fileName: dto.fileName,
      fileSize: dto.fileSize,
      ...(dto.parentId ? { parent: { connect: { id: dto.parentId } } } : {}),
      ...(attachments.length ? { attachments: { create: attachments } } : {}),
    };
    const message = await this.prisma.communityMessage.create({
      data,
      include: messageInclude,
    });
    await this.prisma.communityChannel.update({
      where: { id: channelId },
      data: { updatedAt: new Date() },
    });
    return message;
  }

  registerUpload(file: Express.Multer.File, user: RequestUser) {
    return this.prisma.communityUpload.create({
      data: {
        fileName: file.filename,
        ownerId: user.userId,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      },
    });
  }

  private async attachableFile(fileName: string, user: RequestUser) {
    if (!/^[a-f0-9-]+\.[a-z0-9]+$/i.test(fileName))
      throw new BadRequestException('Некорректное вложение');
    const uploaded = await this.prisma.communityUpload.findUnique({
      where: { fileName },
    });
    // Existing files retain their channel permissions. Knowing a path grants no right to attach it.
    if (uploaded?.ownerId !== user.userId)
      await this.mediaAccess(fileName, user);
    const info = await stat(join(uploadsRoot, 'community', fileName)).catch(
      () => null,
    );
    if (!info?.isFile() || info.size === 0)
      throw new BadRequestException('Файл вложения недоступен или пуст');
    return uploaded;
  }

  async mediaAccess(fileName: string, user: RequestUser) {
    if (!/^[a-f0-9-]+\.[a-z0-9]+$/i.test(fileName))
      throw new NotFoundException('Файл не найден');
    const messages = await this.prisma.communityMessage.findMany({
      where: {
        OR: [
          { contentUrl: `/uploads/community/${fileName}` },
          { attachments: { some: { fileName } } },
        ],
      },
      select: { channelId: true },
    });
    const channel = await this.prisma.communityChannel.findFirst({
      where: {
        id: { in: [...new Set(messages.map((message) => message.channelId))] },
        AND: [
          {
            OR: [
              { type: { not: 'CHAT' } },
              { memberIds: { has: user.userId } },
            ],
          },
          {
            OR: [
              { allowedRoles: { isEmpty: true } },
              { allowedRoles: { has: user.role } },
            ],
          },
        ],
      },
      select: { id: true },
    });
    if (channel) return;
    throw new ForbiddenException('Нет доступа к файлу');
  }

  async deleteMessage(id: string, user: RequestUser) {
    const message = await this.prisma.communityMessage.findUnique({
      where: { id },
      select: { id: true, authorId: true, channelId: true },
    });
    if (!message) throw new NotFoundException('Сообщение не найдено');
    const channel = await this.assertChannelAccess(message.channelId, user);
    // Company-wide moderators do not get access to private employee chats.
    if (
      message.authorId !== user.userId &&
      !(channel.isNews && hasPermission(user.role, 'community:manage'))
    )
      throw new ForbiddenException('Недостаточно прав');
    await this.prisma.communityMessage.delete({ where: { id } });
    return { id, deleted: true };
  }

  async toggleReaction(messageId: string, user: RequestUser, dto: ReactionDto) {
    const message = await this.prisma.communityMessage.findUnique({
      where: { id: messageId },
      select: { channelId: true },
    });
    if (!message) throw new NotFoundException('Сообщение не найдено');
    await this.assertChannelAccess(message.channelId, user);
    const existing = await this.prisma.communityMessageReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId: user.userId,
          emoji: dto.emoji,
        },
      },
    });
    if (existing)
      await this.prisma.communityMessageReaction.delete({
        where: { id: existing.id },
      });
    else
      await this.prisma.communityMessageReaction.create({
        data: { messageId, userId: user.userId, emoji: dto.emoji },
      });
    return this.prisma.communityMessageReaction.findMany({
      where: { messageId },
      include: { user: { select: { id: true, name: true } } },
    });
  }
}
