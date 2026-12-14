import { CommunityService } from './community.service';
import { PrismaService } from '../prisma/prisma.service';
import { CommunityMessageType } from '@prisma/client';
import { stat } from 'fs/promises';
jest.mock('fs/promises', () => ({ stat: jest.fn() }));
describe('Community upload ownership', () => {
  const fileName = '12345678-1234.webm';
  const path = '/uploads/community/' + fileName;
  const user = { userId: 'sender', role: 'NONE' as const, email: 's@test' };
  const db = {
    communityUpload: { findUnique: jest.fn() },
    communityChannel: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    communityMessage: { findMany: jest.fn(), create: jest.fn() },
  };
  const service = new CommunityService(db as unknown as PrismaService);
  beforeEach(() => {
    jest.resetAllMocks();
    db.communityChannel.findUnique.mockResolvedValue({
      id: 'own',
      type: 'CHAT',
      memberIds: ['sender', 'recipient'],
      allowedRoles: [],
    });
    db.communityUpload.findUnique.mockResolvedValue({
      ownerId: 'sender',
      originalName: 'voice.webm',
      mimeType: 'audio/webm',
      size: 10,
    });
    db.communityMessage.findMany.mockResolvedValue([{ channelId: 'private' }]);
    db.communityChannel.findFirst.mockResolvedValue(null);
    (stat as jest.Mock).mockResolvedValue({ isFile: () => true, size: 10 });
  });
  it('accepts the owner and ignores client-provided MIME metadata', async () => {
    await service.createMessage('own', user, {
      type: CommunityMessageType.VOICE,
      contentUrl: path,
      mimeType: 'text/html',
      duration: 1,
    });
    expect(db.communityMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ mimeType: 'audio/webm' }) as unknown,
      }),
    );
  });
  it('cannot acquire a private file by referencing its path in an accessible chat', async () => {
    db.communityUpload.findUnique.mockResolvedValue({
      ownerId: 'someone-else',
    });
    await expect(
      service.createMessage('own', user, {
        type: CommunityMessageType.VOICE,
        contentUrl: path,
      }),
    ).rejects.toThrow('Нет доступа');
    expect(db.communityMessage.create).not.toHaveBeenCalled();
  });
  it('protects legacy media and attachment paths too', async () => {
    db.communityUpload.findUnique.mockResolvedValue(null);
    await expect(
      service.createMessage('own', user, {
        type: CommunityMessageType.FILE,
        attachments: [{ fileName, path, originalName: 'voice' }],
      }),
    ).rejects.toThrow('Нет доступа');
    await expect(
      service.createMessage('own', user, {
        type: CommunityMessageType.FILE,
        attachments: [{ fileName, path: path + 'x', originalName: 'voice' }],
      }),
    ).rejects.toThrow('Некорректное');
  });
  it('rejects missing files and non-audio uploads presented as voice', async () => {
    (stat as jest.Mock).mockRejectedValue(new Error('missing'));
    await expect(
      service.createMessage('own', user, {
        type: CommunityMessageType.VOICE,
        contentUrl: path,
      }),
    ).rejects.toThrow('недоступен');
    (stat as jest.Mock).mockResolvedValue({ isFile: () => true, size: 10 });
    db.communityUpload.findUnique.mockResolvedValue({
      ownerId: 'sender',
      mimeType: 'image/png',
    });
    await expect(
      service.createMessage('own', user, {
        type: CommunityMessageType.VOICE,
        contentUrl: path,
      }),
    ).rejects.toThrow('аудиофайл');
  });
});
