import { CommunityService } from './community.service';
import { PrismaService } from '../prisma/prisma.service';
import { CommunityMessageType, UserRole } from '@prisma/client';

const employee = {
  userId: 'employee',
  email: 'employee@test.local',
  role: UserRole.NONE,
};
const director = {
  userId: 'director',
  email: 'director@test.local',
  role: UserRole.DIRECTOR,
};
const news = {
  id: 'news',
  type: 'GLOBAL',
  isNews: true,
  allowedRoles: [],
  memberIds: [],
  publisherIds: [],
};
const privateChat = {
  id: 'private',
  type: 'CHAT',
  isNews: false,
  allowedRoles: [],
  memberIds: ['employee', 'other'],
  publisherIds: [],
};

describe('Community permissions, posts and comments', () => {
  const prisma = {
    employeeAdmission: { findMany: jest.fn() },
    user: { count: jest.fn(), findMany: jest.fn() },
    communityChannel: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
    },
    communityMessage: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    communityMessageReaction: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      findMany: jest.fn(),
    },
  };
  const service = new CommunityService(prisma as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.communityChannel.findUnique.mockResolvedValue(news);
    prisma.communityMessage.create.mockResolvedValue({ id: 'created' });
    prisma.communityMessage.findMany.mockResolvedValue([]);
    prisma.communityChannel.update.mockResolvedValue(news);
  });
  it('allows news reading but prevents employees from publishing', async () => {
    await service.findMessages('news', employee);
    await expect(
      service.createMessage('news', employee, {
        type: CommunityMessageType.TEXT,
        text: 'Post',
      }),
    ).rejects.toThrow('Публиковать новости');
    expect(prisma.communityMessage.create).not.toHaveBeenCalled();
  });
  it('blocks access to role broadcasts even when isNews is true', async () => {
    prisma.communityChannel.findUnique.mockResolvedValue({
      ...news,
      id: 'accounting',
      allowedRoles: ['DIRECTOR', 'DEPUTY', 'ACCOUNTING'],
    });
    prisma.communityMessage.findUnique.mockResolvedValue({
      channelId: 'accounting',
      parentId: null,
    });
    await expect(service.findMessages('accounting', employee)).rejects.toThrow(
      'Нет доступа',
    );
    await expect(service.findComments('post', employee)).rejects.toThrow(
      'Нет доступа',
    );
    await expect(
      service.createMessage('accounting', employee, {
        type: CommunityMessageType.TEXT,
        text: 'test',
      }),
    ).rejects.toThrow('Нет доступа');
    await expect(
      service.toggleReaction('post', employee, { emoji: '👍' }),
    ).rejects.toThrow('Нет доступа');
    await service.findMessages('accounting', {
      ...employee,
      role: UserRole.ACCOUNTING,
    });
    await service.createMessage('accounting', director, {
      type: CommunityMessageType.TEXT,
      text: 'Broadcast',
    });
  });
  it('filters broadcast listing by role and preserves private chat membership', async () => {
    prisma.communityChannel.findMany.mockResolvedValue([]);
    await service.findChannels(employee);
    expect(prisma.communityChannel.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            { type: 'CHAT', memberIds: { has: employee.userId } },
            {
              type: { not: 'CHAT' },
              OR: [
                { allowedRoles: { isEmpty: true } },
                { allowedRoles: { has: employee.role } },
              ],
            },
          ],
        },
      }),
    );
  });
  it('shows only employees admitted through a signed hire order, even before account creation', async () => {
    prisma.employeeAdmission.findMany.mockResolvedValue([
      {
        personId: 'person',
        admittedAt: new Date(),
        document: { startDate: new Date() },
        person: {
          name: 'Коллега',
          position: 'Инженер',
          department: { name: 'Сервис' },
        },
      },
    ]);
    const result = await service.newcomers();
    expect(prisma.employeeAdmission.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          person: { status: 'active', hireRequired: false },
          document: {
            status: 'Подписан',
            startDate: {
              gte: expect.any(Date) as unknown,
              lte: expect.any(Date) as unknown,
            },
          },
        }) as unknown,
      }),
    );
    expect(result[0]).toEqual(
      expect.objectContaining({ position: 'Инженер', department: 'Сервис' }),
    );
    expect(result[0]).not.toHaveProperty('person');
  });
  it('allows leaders and explicitly assigned authors to publish', async () => {
    await service.createMessage('news', director, {
      type: CommunityMessageType.TEXT,
      text: 'Post',
    });
    prisma.communityChannel.findUnique.mockResolvedValue({
      ...news,
      publisherIds: ['employee'],
    });
    await service.createMessage('news', employee, {
      type: CommunityMessageType.TEXT,
      text: 'Post',
    });
    expect(prisma.communityMessage.create).toHaveBeenCalledTimes(2);
  });
  it('lets employees comment without news publishing permission', async () => {
    prisma.communityMessage.findUnique.mockResolvedValue({
      id: 'post',
      channelId: 'news',
      parentId: null,
    });
    await service.createMessage('news', employee, {
      type: CommunityMessageType.TEXT,
      text: 'Comment',
      parentId: 'post',
    });
    expect(prisma.communityMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          parent: { connect: { id: 'post' } },
        }) as unknown,
      }),
    );
    prisma.communityMessage.findUnique.mockResolvedValue({
      channelId: 'different',
      parentId: null,
    });
    await expect(
      service.createMessage('news', employee, {
        type: CommunityMessageType.TEXT,
        text: 'Comment',
        parentId: 'post',
      }),
    ).rejects.toThrow('Нельзя ответить');
  });
  it('blocks private reads, posts, comments and reactions for a director outside the chat', async () => {
    prisma.communityChannel.findUnique.mockResolvedValue(privateChat);
    prisma.communityMessage.findUnique.mockResolvedValue({
      channelId: 'private',
      authorId: 'employee',
      parentId: null,
    });
    await expect(service.findMessages('private', director)).rejects.toThrow(
      'Нет доступа',
    );
    await expect(
      service.createMessage('private', director, {
        type: CommunityMessageType.TEXT,
        text: 'test',
      }),
    ).rejects.toThrow('Нет доступа');
    await expect(service.findComments('message', director)).rejects.toThrow(
      'Нет доступа',
    );
    await expect(
      service.toggleReaction('message', director, { emoji: '👍' }),
    ).rejects.toThrow('Нет доступа');
    expect(prisma.communityMessageReaction.findUnique).not.toHaveBeenCalled();
  });
  it('lets employees create groups and includes their own account', async () => {
    prisma.user.count.mockResolvedValue(3);
    await service.createChannel(
      { type: 'CHAT', name: 'Team', memberIds: ['other', 'third', 'employee'] },
      employee,
    );
    expect(prisma.communityChannel.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: 'CHAT',
        memberIds: ['employee', 'other', 'third'],
        createdById: 'employee',
      }) as unknown,
    });
    await expect(
      service.createChannel({ type: 'GLOBAL', name: 'Other' }, employee),
    ).rejects.toThrow('Недостаточно прав');
  });
  it('prevents self-assignment of publishers and deletion of news', async () => {
    await expect(
      service.updatePublishers(
        'news',
        { publisherIds: ['employee'] },
        employee,
      ),
    ).rejects.toThrow('Недостаточно прав');
    await expect(service.deleteChannel('news', director)).rejects.toThrow(
      'нельзя удалить',
    );
  });
  it('protects media by channel membership and rejects unsafe filenames', async () => {
    prisma.communityChannel.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'private' });
    prisma.communityMessage.findMany.mockResolvedValue([
      { channelId: 'private' },
    ]);
    await expect(
      service.mediaAccess('12345678-1234.webm', director),
    ).rejects.toThrow('Нет доступа');
    await service.mediaAccess('12345678-1234.webm', employee);
    expect(prisma.communityChannel.findFirst).toHaveBeenCalledTimes(2);
    expect(prisma.communityChannel.findFirst).toHaveBeenLastCalledWith({
      where: {
        id: { in: ['private'] },
        AND: [
          {
            OR: [
              { type: { not: 'CHAT' } },
              { memberIds: { has: employee.userId } },
            ],
          },
          {
            OR: [
              { allowedRoles: { isEmpty: true } },
              { allowedRoles: { has: employee.role } },
            ],
          },
        ],
      },
      select: { id: true },
    });
    await expect(
      service.mediaAccess('../other-file', employee),
    ).rejects.toThrow('Файл не найден');
  });
  it('rejects empty content and cross-channel pagination', async () => {
    await expect(
      service.createMessage('news', director, {
        type: CommunityMessageType.TEXT,
        text: '  ',
      }),
    ).rejects.toThrow('Сообщение пустое');
    await expect(
      service.createMessage('news', director, {
        type: CommunityMessageType.VOICE,
        contentUrl: 'https://example.com/x',
      }),
    ).rejects.toThrow('Некорректное голосовое');
    prisma.communityMessage.findUnique.mockResolvedValue({
      channelId: 'other',
      parentId: null,
    });
    await expect(
      service.findMessages('news', employee, 'foreign-message'),
    ).rejects.toThrow('Неверная страница');
  });
});
