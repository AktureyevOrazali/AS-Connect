import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtStrategy } from './jwt.strategy';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';

describe('Demo identity isolation', () => {
  const account = {
    id: 'demo-id',
    email: 'manager@demo.azia.local',
    role: 'MANAGER',
    personId: null,
    person: null,
    isActive: false,
    credentialVersion: 0,
  };
  const payload: JwtPayload = {
    sub: 'demo-id',
    email: account.email,
    role: 'MANAGER',
    demo: true,
  };
  const request = { path: '/api/auth/me', method: 'GET' };
  const db = { user: { findUnique: jest.fn() } };
  const config = new ConfigService({
    JWT_SECRET: 'test-secret-for-demo-isolation',
    DEV_FREE_LOGIN: 'true',
  });
  const strategy = new JwtStrategy(config, db as unknown as PrismaService);
  beforeEach(() => {
    db.user.findUnique.mockResolvedValue(account);
    config.set('DEV_FREE_LOGIN', 'true');
  });
  it('accepts a signed demo session with no employee or department identity', async () => {
    expect(await strategy.validate(request, payload)).toMatchObject({
      userId: 'demo-id',
      role: 'MANAGER',
      personId: null,
      departmentId: null,
    });
  });
  it('rejects a demo token after demo mode is disabled', async () => {
    config.set('DEV_FREE_LOGIN', 'false');
    await expect(strategy.validate(request, payload)).rejects.toThrow(
      'disabled',
    );
  });
  it('requires a demo token and rejects linking or changing its role', async () => {
    await expect(
      strategy.validate(request, { ...payload, demo: false }),
    ).rejects.toThrow();
    db.user.findUnique.mockResolvedValue({ ...account, personId: 'employee' });
    await expect(strategy.validate(request, payload)).rejects.toThrow();
    db.user.findUnique.mockResolvedValue({ ...account, role: 'DIRECTOR' });
    await expect(strategy.validate(request, payload)).rejects.toThrow();
  });
  it('keeps normal password sessions attached to the actual employee and stored role', async () => {
    db.user.findUnique.mockResolvedValue({
      ...account,
      id: 'actual',
      email: 'manager@azia.local',
      isActive: true,
      personId: 'person',
      person: { departmentId: 'department' },
    });
    expect(
      await strategy.validate(request, {
        ...payload,
        sub: 'actual',
        demo: false,
      }),
    ).toMatchObject({
      userId: 'actual',
      role: 'MANAGER',
      personId: 'person',
      departmentId: 'department',
    });
  });
});
