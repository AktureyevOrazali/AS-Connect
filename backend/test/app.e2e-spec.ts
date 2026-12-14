import * as bcrypt from 'bcrypt';
import {
  Global,
  INestApplication,
  Module,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthModule } from '../src/auth/auth.module';
import { UsersModule } from '../src/users/users.module';
import { PrismaService } from '../src/prisma/prisma.service';

const testPassword = bcrypt.hashSync('demo123', 4);
const director = {
  password: testPassword,
  id: 'director',
  email: 'director@test.local',
  name: 'Director',
  role: 'DIRECTOR',
  isActive: true,
};
const employee = {
  password: testPassword,
  id: 'employee',
  email: 'employee@test.local',
  name: 'Employee',
  role: 'NONE',
  isActive: true,
};
const prisma = {
  department: {
    findFirst: jest
      .fn()
      .mockResolvedValue({ id: '00000000-0000-4000-8000-000000000001' }),
    findMany: jest.fn().mockResolvedValue([
      {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Department',
        organization: { id: 'org', name: 'Organization' },
      },
    ]),
  },
  user: {
    count: jest.fn().mockResolvedValue(2),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
};
@Global()
@Module({
  providers: [{ provide: PrismaService, useValue: prisma }],
  exports: [PrismaService],
})
class TestDatabaseModule {}

describe('Authentication and authorization (HTTP)', () => {
  let app: INestApplication<App>;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          ignoreEnvVars: true,
          load: [
            () => ({
              JWT_SECRET: 'test-only-secret',
              JWT_EXPIRES_IN: '1h',
              DEV_FREE_LOGIN: 'true',
            }),
          ],
        }),
        TestDatabaseModule,
        AuthModule,
        UsersModule,
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  beforeEach(() => {
    prisma.user.findUnique.mockImplementation(
      (query: { where: { id?: string; email?: string } }) => {
        const user = [director, employee].find(
          (item) =>
            item.id === query.where.id || item.email === query.where.email,
        );
        return Promise.resolve(user ?? null);
      },
    );
  });
  afterAll(async () => {
    await app.close();
  });

  it('requires a token even in demo mode', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).post('/api/users').send({}).expect(401);
  });
  it('provides registration department choices without requiring a session', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/auth/registration-options')
      .expect(200);
    expect(response.body).toEqual([
      {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Department',
        organization: { id: 'org', name: 'Organization' },
      },
    ]);
  });
  it('requires a department for public registration', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: 'missing-department@test.local',
        name: 'Employee',
        password: 'secret123',
      })
      .expect(400);
  });
  it('rejects an unknown demo email instead of logging in as administrator', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'unknown@test.local', password: 'demo123' })
      .expect(401);
  });
  it('does not expose a public privileged registration endpoint', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'attacker@test.local',
        password: 'secret123',
        name: 'Attacker',
        role: 'DIRECTOR',
      })
      .expect(404);
  });
  it('creates an inactive employee signup without granting a session', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: 'new@test.local',
        password: 'secret123',
        name: 'New User',
        departmentId: '00000000-0000-4000-8000-000000000001',
      })
      .expect(201);
    expect(response.body).toEqual({ status: 'pending' });
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        email: 'new@test.local',
        password: expect.not.stringContaining('secret123') as unknown,
        name: 'New User',
        role: 'NONE',
        isActive: false,
        person: {
          create: {
            name: 'New User',
            department: {
              connect: { id: '00000000-0000-4000-8000-000000000001' },
            },
            position: null,
            status: 'active',
            portal: false,
          },
        },
      },
    });
    prisma.user.findUnique.mockResolvedValue({
      ...director,
      email: 'new@test.local',
      isActive: false,
    });
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'new@test.local', password: 'secret123' })
      .expect(401);
  });
  it('validates public signup and rejects duplicate emails', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: 'new@test.local',
        password: 'secret123',
        name: '   ',
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: 'new@test.local',
        password: '123',
        name: 'New',
        role: 'ADMIN',
      })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: director.email,
        password: 'secret123',
        name: 'New',
        departmentId: '00000000-0000-4000-8000-000000000001',
      })
      .expect(409);
    await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        email: 'new@test.local',
        password: 'secret123',
        name: 'New',
        role: 'DIRECTOR',
        isActive: true,
      })
      .expect(400);
  });
  it('returns a valid session and uses the configured lifetime', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: director.email, password: 'demo123' })
      .expect(201);
    const body = login.body as { access_token: string };
    const payload = JSON.parse(
      Buffer.from(body.access_token.split('.')[1], 'base64url').toString(),
    ) as { exp: number; iat: number };
    expect(payload.exp - payload.iat).toBe(3600);
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(body.access_token, { type: 'bearer' })
      .expect(200);
  });
  it('blocks role escalation by an employee', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: employee.email, password: 'demo123' });
    const body = login.body as { access_token: string };
    await request(app.getHttpServer())
      .patch('/api/users/00000000-0000-4000-8000-000000000000')
      .auth(body.access_token, { type: 'bearer' })
      .send({ role: 'DIRECTOR' })
      .expect(403);
  });
  it('revokes a previously issued token when an account is disabled', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: director.email, password: 'demo123' });
    const body = login.body as { access_token: string };
    prisma.user.findUnique.mockResolvedValue({ ...director, isActive: false });
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(body.access_token, { type: 'bearer' })
      .expect(401);
  });
  it('rejects fields outside the login contract', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: director.email, password: 'demo123', role: 'DIRECTOR' })
      .expect(400);
  });
  it('limits temporary-password sessions to profile and password change endpoints', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...employee,
      mustChangePassword: true,
    });
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: employee.email, password: 'demo123' })
      .expect(201);
    const { access_token } = login.body as { access_token: string };
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth(access_token, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/users/assignable')
      .auth(access_token, { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/auth/change-password')
      .auth(access_token, { type: 'bearer' })
      .send({ currentPassword: 'demo123', newPassword: 'short' })
      .expect(400);
  });
  it('revokes old sessions after a password reset', async () => {
    const login = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: employee.email, password: 'demo123' })
      .expect(201);
    prisma.user.findUnique.mockResolvedValue({
      ...employee,
      credentialVersion: 1,
    });
    await request(app.getHttpServer())
      .get('/api/auth/me')
      .auth((login.body as { access_token: string }).access_token, {
        type: 'bearer',
      })
      .expect(401);
  });
});
