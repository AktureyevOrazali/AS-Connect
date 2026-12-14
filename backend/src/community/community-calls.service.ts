import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomUUID } from 'crypto';
import { CommunityService } from './community.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';

export interface CallSignal {
  seq: number;
  from: string;
  kind: 'offer' | 'answer' | 'ice';
  payload: string;
}
export interface CallSession {
  id: string;
  channelId: string;
  callerId: string;
  recipientId: string;
  mode: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended';
  createdAt: number;
  updatedAt: number;
  lastSeen: Record<string, number>;
  signals: CallSignal[];
}

/** Ephemeral signaling for two-party calls on a single server instance. No media is stored. */
@Injectable()
export class CommunityCallsService {
  private readonly sessions = new Map<string, CallSession>();
  constructor(
    private readonly community: CommunityService,
    private readonly config: ConfigService,
  ) {}

  private prune() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (session.status === 'ringing' && now - session.createdAt > 60000) {
        session.status = 'ended';
        session.updatedAt = now;
      }
      if (
        session.status === 'active' &&
        [session.callerId, session.recipientId].some(
          (userId) => now - session.lastSeen[userId] > 45000,
        )
      ) {
        session.status = 'ended';
        session.updatedAt = now;
      }
      if (now - session.updatedAt > 120000) this.sessions.delete(id);
    }
  }

  async start(channelId: string, user: RequestUser, mode: 'audio' | 'video') {
    this.prune();
    const channel = await this.community.assertChannelAccess(channelId, user);
    if (channel.type !== 'CHAT' || channel.memberIds.length !== 2)
      throw new BadRequestException('Звонки доступны в личных чатах');
    const recipientId = channel.memberIds.find((id) => id !== user.userId)!;
    const participants = [user.userId, recipientId];
    if (
      [...this.sessions.values()].some(
        (call) =>
          call.status !== 'ended' &&
          participants.some((id) =>
            [call.callerId, call.recipientId].includes(id),
          ),
      )
    )
      throw new ConflictException('Участник уже занят звонком');
    const now = Date.now();
    const session: CallSession = {
      id: randomUUID(),
      channelId,
      callerId: user.userId,
      recipientId,
      mode,
      status: 'ringing',
      createdAt: now,
      updatedAt: now,
      lastSeen: { [user.userId]: now, [recipientId]: now },
      signals: [],
    };
    this.sessions.set(session.id, session);
    return this.publicState(session);
  }

  private publicState(session: CallSession) {
    return {
      id: session.id,
      channelId: session.channelId,
      callerId: session.callerId,
      recipientId: session.recipientId,
      mode: session.mode,
      status: session.status,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    };
  }

  async current(user: RequestUser) {
    this.prune();
    const session = [...this.sessions.values()].find(
      (call) =>
        call.status !== 'ended' &&
        [call.callerId, call.recipientId].includes(user.userId),
    );
    if (!session) return null;
    await this.community.assertChannelAccess(session.channelId, user);
    return this.publicState(session);
  }

  private async access(id: string, user: RequestUser) {
    this.prune();
    const session = this.sessions.get(id);
    if (!session) throw new NotFoundException('Звонок завершён');
    if (![session.callerId, session.recipientId].includes(user.userId))
      throw new ForbiddenException('Нет доступа к звонку');
    await this.community.assertChannelAccess(session.channelId, user);
    return session;
  }

  async poll(id: string, user: RequestUser, after: number) {
    const session = await this.access(id, user);
    if (session.status !== 'ended') {
      session.updatedAt = Date.now();
      session.lastSeen[user.userId] = session.updatedAt;
    }
    return {
      ...this.publicState(session),
      signals: session.signals.filter(
        (signal) => signal.seq > after && signal.from !== user.userId,
      ),
    };
  }

  async accept(id: string, user: RequestUser) {
    const session = await this.access(id, user);
    if (session.recipientId !== user.userId || session.status !== 'ringing')
      throw new BadRequestException('Звонок недоступен');
    session.status = 'active';
    session.updatedAt = Date.now();
    session.lastSeen[user.userId] = session.updatedAt;
    return this.publicState(session);
  }

  async end(id: string, user: RequestUser) {
    const session = await this.access(id, user);
    session.status = 'ended';
    session.updatedAt = Date.now();
    return this.publicState(session);
  }

  async signal(
    id: string,
    user: RequestUser,
    kind: CallSignal['kind'],
    payload: string,
  ) {
    const session = await this.access(id, user);
    if (session.status === 'ended')
      throw new BadRequestException('Звонок завершён');
    if (
      (kind === 'offer' && session.callerId !== user.userId) ||
      (kind === 'answer' && session.recipientId !== user.userId)
    )
      throw new ForbiddenException('Недопустимый сигнал');
    if (session.signals.length >= 256)
      throw new BadRequestException('Лимит сигналов');
    try {
      JSON.parse(payload);
    } catch {
      throw new BadRequestException('Некорректный сигнал');
    }
    session.signals.push({
      seq: session.signals.length + 1,
      from: user.userId,
      kind,
      payload,
    });
    session.updatedAt = Date.now();
    return { sent: true };
  }

  iceServers(userId = 'session') {
    const turnUrls = this.config.get<string>('COMMUNITY_TURN_URLS');
    if (turnUrls) {
      const secret = this.config.get<string>('COMMUNITY_TURN_SECRET');
      let urls: unknown;
      try {
        urls = JSON.parse(turnUrls);
      } catch {
        throw new ServiceUnavailableException(
          'Некорректная конфигурация сервера звонков',
        );
      }
      if (
        !secret ||
        secret.length < 32 ||
        !Array.isArray(urls) ||
        !urls.length ||
        !urls.every(
          (url) => typeof url === 'string' && /^turns?:[^\s]+$/.test(url),
        )
      )
        throw new ServiceUnavailableException('Сервер звонков не настроен');
      const username = `${Math.floor(Date.now() / 1000) + 86400}:${userId}`;
      const credential = createHmac('sha1', secret)
        .update(username)
        .digest('base64');
      return {
        iceServers: [{ urls: urls as string[], username, credential }],
        ...(this.config.get<string>('COMMUNITY_FORCE_RELAY') === 'true'
          ? { iceTransportPolicy: 'relay' as const }
          : {}),
      };
    }
    const raw = this.config.get<string>('COMMUNITY_ICE_SERVERS');
    if (!raw) return { iceServers: [] };
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error('invalid');
      return {
        iceServers: parsed as {
          urls: string | string[];
          username?: string;
          credential?: string;
        }[],
      };
    } catch {
      throw new ServiceUnavailableException(
        'Некорректная конфигурация сервера звонков',
      );
    }
  }
}
