import { CommunityCallsService } from './community-calls.service';
import { CommunityService } from './community.service';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { createHmac } from 'crypto';

describe('Two-party call signaling', () => {
  const community = { assertChannelAccess: jest.fn() };
  const config = { get: jest.fn() };
  const caller = {
    userId: 'one',
    email: 'one@test.local',
    role: UserRole.NONE,
  };
  const recipient = {
    userId: 'two',
    email: 'two@test.local',
    role: UserRole.NONE,
  };
  const outsider = { ...caller, userId: 'outside' };
  let service: CommunityCallsService;
  beforeEach(() => {
    jest.resetAllMocks();
    community.assertChannelAccess.mockResolvedValue({
      type: 'CHAT',
      memberIds: ['one', 'two'],
    });
    service = new CommunityCallsService(
      community as unknown as CommunityService,
      config as unknown as ConfigService,
    );
  });
  afterEach(() => jest.useRealTimers());
  it('issues user-bound expiring TURN credentials without disclosing the shared secret', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-11-12T00:00:00Z'));
    const secret = 'a'.repeat(40);
    config.get.mockImplementation(
      (key: string) =>
        ({
          COMMUNITY_TURN_URLS: '["turns:turn.example.com:5349?transport=tcp"]',
          COMMUNITY_TURN_SECRET: secret,
          COMMUNITY_FORCE_RELAY: 'true',
        })[key],
    );
    const result = service.iceServers(caller.userId);
    const username = `${Math.floor(Date.now() / 1000) + 86400}:${caller.userId}`;
    expect(result).toEqual({
      iceServers: [
        {
          urls: ['turns:turn.example.com:5349?transport=tcp'],
          username,
          credential: createHmac('sha1', secret)
            .update(username)
            .digest('base64'),
        },
      ],
      iceTransportPolicy: 'relay',
    });
    expect(JSON.stringify(result)).not.toContain(secret);
  });
  it('fails explicitly for malformed or incomplete TURN configuration', () => {
    config.get.mockImplementation((key: string) =>
      key === 'COMMUNITY_TURN_URLS' ? 'not-json' : undefined,
    );
    expect(() => service.iceServers(caller.userId)).toThrow('конфигурация');
    config.get.mockImplementation((key: string) =>
      key === 'COMMUNITY_TURN_URLS' ? '["turn:example.com:3478"]' : undefined,
    );
    expect(() => service.iceServers(caller.userId)).toThrow('не настроен');
  });
  it('supports ring, accept, SDP/ICE exchange and end with participant checks', async () => {
    const call = await service.start('private', caller, 'video');
    await expect(service.accept(call.id, caller)).rejects.toThrow('недоступен');
    await expect(service.poll(call.id, outsider, 0)).rejects.toThrow(
      'Нет доступа',
    );
    await service.signal(
      call.id,
      caller,
      'offer',
      JSON.stringify({ type: 'offer', sdp: 'test' }),
    );
    expect((await service.poll(call.id, recipient, 0)).signals).toHaveLength(1);
    expect((await service.poll(call.id, caller, 0)).signals).toHaveLength(0);
    expect((await service.accept(call.id, recipient)).status).toBe('active');
    await service.signal(
      call.id,
      recipient,
      'answer',
      JSON.stringify({ type: 'answer', sdp: 'test' }),
    );
    expect((await service.poll(call.id, caller, 0)).signals[0].kind).toBe(
      'answer',
    );
    await expect(
      service.signal(call.id, caller, 'answer', '{}'),
    ).rejects.toThrow('Недопустимый');
    expect((await service.end(call.id, caller)).status).toBe('ended');
    await expect(
      service.signal(call.id, recipient, 'ice', '{}'),
    ).rejects.toThrow('завершён');
  });
  it('prevents competing calls and calls in news/groups', async () => {
    await service.start('private', caller, 'audio');
    await expect(service.start('private', recipient, 'audio')).rejects.toThrow(
      'занят',
    );
    community.assertChannelAccess.mockResolvedValue({
      type: 'GLOBAL',
      memberIds: [],
    });
    await expect(service.start('news', caller, 'audio')).rejects.toThrow(
      'личных чатах',
    );
  });
  it('expires unanswered calls and avoids third-party ICE by default', async () => {
    jest.useFakeTimers();
    const call = await service.start('private', caller, 'audio');
    jest.advanceTimersByTime(61000);
    expect((await service.poll(call.id, caller, 0)).status).toBe('ended');
    expect(await service.current(recipient)).toBeNull();
    expect(service.iceServers()).toEqual({ iceServers: [] });
  });
  it('releases both users when one participant disappears while the other keeps polling', async () => {
    jest.useFakeTimers();
    const call = await service.start('private', caller, 'audio');
    await service.accept(call.id, recipient);
    jest.advanceTimersByTime(30000);
    expect((await service.poll(call.id, caller, 0)).status).toBe('active');
    jest.advanceTimersByTime(16000);
    expect((await service.poll(call.id, caller, 0)).status).toBe('ended');
    expect(await service.current(recipient)).toBeNull();
    await expect(
      service.start('private', recipient, 'audio'),
    ).resolves.toMatchObject({ status: 'ringing' });
  });
  it('keeps a long call active while both participants send heartbeats', async () => {
    jest.useFakeTimers();
    const call = await service.start('private', caller, 'audio');
    await service.accept(call.id, recipient);
    for (let minute = 0; minute < 5; minute++) {
      jest.advanceTimersByTime(30000);
      expect((await service.poll(call.id, caller, 0)).status).toBe('active');
      expect((await service.poll(call.id, recipient, 0)).status).toBe('active');
    }
  });
});
