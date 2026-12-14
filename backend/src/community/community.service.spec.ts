import { CommunityService } from './community.service';
import { PrismaService } from '../prisma/prisma.service';
import { CommunityMessageType, UserRole } from '@prisma/client';

describe('Community channel access', () => {
  const prisma = {
    communityChannel: { findUnique: jest.fn(), update: jest.fn() },
    user: { count: jest.fn() },
    communityMessage: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    communityMessageReaction: { findUnique: jest.fn() },
  };
  const service = new CommunityService(prisma as unknown as PrismaService);
  const user = {
    userId: 'user',
    email: 'user@example.com',
    role: UserRole.NONE,
  };
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.communityChannel.findUnique.mockResolvedValue({
      allowedRoles: ['DIRECTOR'],
    });
    prisma.communityMessage.findUnique.mockResolvedValue({
      channelId: 'private',
      authorId: 'user',
    });
  });
  it('blocks reading messages by a known private channel ID', async () => {
    await expect(service.findMessages('private', user)).rejects.toThrow(
      'Нет доступа',
    );
    expect(prisma.communityMessage.findMany).not.toHaveBeenCalled();
  });
  it('blocks posting messages to a private channel', async () => {
    await expect(
      service.createMessage('private', user, {
        type: CommunityMessageType.TEXT,
        text: 'test',
      }),
    ).rejects.toThrow('Нет доступа');
    expect(prisma.communityMessage.create).not.toHaveBeenCalled();
  });
  it('blocks reacting to private messages', async () => {
    await expect(
      service.toggleReaction('message', user, { emoji: '👍' }),
    ).rejects.toThrow('Нет доступа');
    expect(prisma.communityMessageReaction.findUnique).not.toHaveBeenCalled();
  });

  it('allows ADMIN to manage news publishers', async () => {
    prisma.communityChannel.findUnique.mockResolvedValue({
      id: 'news',
      isNews: true,
      allowedRoles: [],
    });
    prisma.user.count.mockResolvedValue(1);
    prisma.communityChannel.update.mockResolvedValue({
      publisherIds: ['publisher'],
    });
    await service.updatePublishers(
      'news',
      { publisherIds: ['publisher'] },
      { ...user, role: UserRole.ADMIN },
    );
    expect(prisma.communityChannel.update).toHaveBeenCalledWith({
      where: { id: 'news' },
      data: { publisherIds: ['publisher'] },
    });
  });

  it('does not allow employees to change news publishers', async () => {
    await expect(
      service.updatePublishers('news', { publisherIds: [] }, user),
    ).rejects.toThrow('Недостаточно прав');
    expect(prisma.communityChannel.update).not.toHaveBeenCalled();
  });
});
