import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService role bootstrap and signup', () => {
  const baseUser = {
    id: 'user-1',
    email: 'person@example.kz',
    name: 'Person',
    role: 'DIRECTOR',
    isActive: true,
  };
  const createPrisma = () => ({
    department: { findFirst: jest.fn().mockResolvedValue({ id: 'dept-1' }) },
    user: {
      count: jest.fn(),
      create: jest
        .fn<Promise<typeof baseUser>, [unknown]>()
        .mockResolvedValue(baseUser),
      findUnique: jest.fn().mockResolvedValue(null),
      upsert: jest.fn<Promise<unknown>, [unknown]>(),
      updateMany: jest
        .fn<Promise<{ count: number }>, [unknown]>()
        .mockResolvedValue({ count: 1 }),
    },
  });
  let prisma: ReturnType<typeof createPrisma>;
  let config: { get: jest.Mock };
  let auth: AuthService;

  beforeEach(() => {
    prisma = createPrisma();
    config = { get: jest.fn() };
    auth = new AuthService(
      prisma as unknown as PrismaService,
      { sign: jest.fn().mockReturnValue('token') } as unknown as JwtService,
      config as unknown as ConfigService,
    );
  });

  it('refuses to start an empty installation without explicit administrator secrets', async () => {
    prisma.user.count.mockResolvedValue(0);
    await expect(auth.onModuleInit()).rejects.toThrow(
      'set ADMIN_EMAIL and ADMIN_PASSWORD',
    );
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('creates a DIRECTOR from configured credentials on an empty installation', async () => {
    prisma.user.count.mockResolvedValue(0);
    config.get.mockImplementation(
      (key: string) =>
        ({
          ADMIN_EMAIL: 'first-admin@example.kz',
          ADMIN_PASSWORD: 'a-long-unique-secret',
        })[key],
    );
    await auth.onModuleInit();
    expect(prisma.user.create.mock.calls[0]?.[0]).toMatchObject({
      data: {
        email: 'first-admin@example.kz',
        role: 'DIRECTOR',
        isActive: true,
      },
    });
  });

  it('ignores role supplied to public signup and keeps the account inactive', async () => {
    const request = {
      name: 'Person',
      email: 'person@example.kz',
      password: 'secret123',
      departmentId: 'dept-1',
      position: 'Специалист',
      role: 'DIRECTOR',
    };
    await auth.signup(request);
    expect(prisma.user.create.mock.calls[0]?.[0]).toMatchObject({
      data: {
        role: 'NONE',
        isActive: false,
        person: {
          create: {
            name: 'Person',
            department: { connect: { id: 'dept-1' } },
            position: 'Специалист',
          },
        },
      },
    });
  });
  it('rejects a missing or disallowed department before creating an account or employee', async () => {
    prisma.department.findFirst.mockResolvedValue(null);
    await expect(
      auth.signup({
        name: 'Person',
        email: 'new@test.local',
        password: 'secret123',
        departmentId: 'unknown',
      }),
    ).rejects.toThrow('подразделение');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
  it('requires a password for normal login even when demo mode is enabled', async () => {
    config.get.mockImplementation((key: string) =>
      key === 'DEV_FREE_LOGIN' ? 'true' : undefined,
    );
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      password: bcrypt.hashSync('correct-password', 4),
    });
    await expect(
      auth.login({ email: baseUser.email, password: 'wrong' }),
    ).rejects.toThrow('Invalid credentials');
    await expect(
      auth.login({ email: baseUser.email, password: 'correct-password' }),
    ).resolves.toHaveProperty('access_token');
  });
  it('does not allow demo bypass for a real employee account', async () => {
    config.get.mockImplementation((key: string) =>
      key === 'DEV_FREE_LOGIN' ? 'true' : undefined,
    );
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      password: bcrypt.hashSync('correct-password', 4),
    });
    await expect(
      auth.login({ email: baseUser.email, password: 'wrong', demo: true }),
    ).rejects.toThrow('Демо-вход недоступен');
  });
  it('uses a separate inactive demo identity instead of an employee-bound alias', async () => {
    config.get.mockImplementation((key: string) =>
      key === 'DEV_FREE_LOGIN' ? 'true' : undefined,
    );
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      email: 'manager@azia.local',
      personId: 'actual-person',
    });
    prisma.user.upsert.mockResolvedValue({
      ...baseUser,
      id: 'demo-id',
      email: 'manager@demo.azia.local',
      role: 'MANAGER',
      personId: null,
      isActive: false,
      name: 'Демо · Руководитель отдела',
    });
    const result = await auth.login({
      email: 'manager@azia.local',
      password: '',
      demo: true,
    });
    expect(result.user).toMatchObject({
      id: 'demo-id',
      role: 'MANAGER',
      personId: null,
      departmentId: null,
      isDemo: true,
    });
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.upsert.mock.calls[0][0]).toMatchObject({
      where: { email: 'manager@demo.azia.local' },
      create: { role: 'MANAGER', isActive: false },
      update: {},
    });
  });
  it('refuses demo entry when disabled or attached to a real employee', async () => {
    await expect(
      auth.login({ email: 'manager@azia.local', password: '', demo: true }),
    ).rejects.toThrow('Демо-вход недоступен');
    expect(prisma.user.upsert).not.toHaveBeenCalled();
    config.get.mockImplementation((key: string) =>
      key === 'DEV_FREE_LOGIN' ? 'true' : undefined,
    );
    prisma.user.upsert.mockResolvedValue({
      ...baseUser,
      role: 'MANAGER',
      personId: 'real-person',
      isActive: false,
    });
    await expect(
      auth.login({ email: 'manager@azia.local', password: '', demo: true }),
    ).rejects.toThrow('не должен быть связан');
  });
  it('requires a real login on the dedicated training stand', async () => {
    config.get.mockImplementation((key: string) =>
      ['DEV_FREE_LOGIN', 'AZIA_TRAINING_STAND'].includes(key)
        ? 'true'
        : undefined,
    );
    await expect(
      auth.login({ email: 'admin@azia.local', password: '', demo: true }),
    ).rejects.toThrow('Демо-вход недоступен');
    expect(prisma.user.upsert).not.toHaveBeenCalled();
  });
  it('accepts a service login and returns a required password change without granting demo bypass', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      login: 'as-123',
      mustChangePassword: true,
      password: bcrypt.hashSync('temporary-password', 4),
    });
    const result = await auth.login({
      email: ' AS-123 ',
      password: 'temporary-password',
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { login: 'as-123' } }),
    );
    expect(result.user.mustChangePassword).toBe(true);
    expect(result.user).not.toHaveProperty('password');
  });
  it('requires the current password and rejects reuse before saving a new password', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      credentialVersion: 2,
      password: bcrypt.hashSync('temporary-password', 4),
    });
    await expect(
      auth.changePassword(baseUser.id, {
        currentPassword: 'wrong',
        newPassword: 'a-new-private-password',
      }),
    ).rejects.toThrow('Текущий пароль');
    await expect(
      auth.changePassword(baseUser.id, {
        currentPassword: 'temporary-password',
        newPassword: 'temporary-password',
      }),
    ).rejects.toThrow('отличаться');
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    const result = await auth.changePassword(baseUser.id, {
      currentPassword: 'temporary-password',
      newPassword: 'a-new-private-password',
    });
    expect(result.user.mustChangePassword).toBe(false);
    const update = prisma.user.updateMany.mock.calls[0][0] as {
      data: { password: string; credentialVersion: { increment: number } };
    };
    expect(
      await bcrypt.compare('a-new-private-password', update.data.password),
    ).toBe(true);
    expect(update.data.credentialVersion).toEqual({ increment: 1 });
  });
});
