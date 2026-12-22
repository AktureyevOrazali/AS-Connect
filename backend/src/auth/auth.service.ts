import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { permissionsForRole } from './role-policy';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtPayload } from './interfaces/jwt-payload.interface';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';
import { ChangePasswordDto } from './dto/change-password.dto';
import { randomBytes } from 'node:crypto';
import { DEMO_ACCOUNTS, DEMO_DOMAIN, isDemoAccount } from './demo-accounts';
import {
  testWorkflowAccount,
  testWorkflowOrganization,
  testWorkflowRoles,
} from './test-workflow';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async onModuleInit() {
    await this.seedAdmin();
  }

  private async seedAdmin() {
    const count = await this.prisma.user.count();
    if (count > 0) {
      return;
    }

    const email = this.configService.get<string>('ADMIN_EMAIL')?.trim();
    const password = this.configService.get<string>('ADMIN_PASSWORD');
    if (!email || !password || password.length < 12) {
      throw new Error(
        'Empty user database: set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) to bootstrap the first administrator.',
      );
    }

    const hashed = await bcrypt.hash(password, 10);
    await this.prisma.user.create({
      data: {
        email,
        password: hashed,
        name: 'Генеральный директор',
        role: 'DIRECTOR',
        isActive: true,
      },
    });

    console.log(`Admin user created: ${email}`);
  }

  registrationOptions() {
    return this.prisma.department.findMany({
      where: { name: { not: 'Арендаторы' } },
      select: {
        id: true,
        name: true,
        organization: { select: { id: true, name: true } },
      },
      orderBy: [{ organization: { name: 'asc' } }, { name: 'asc' }],
    });
  }

  async signup(dto: RegisterDto) {
    if (!dto.name.trim()) {
      throw new BadRequestException('Введите имя.');
    }
    const email = dto.email.trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const department = await this.prisma.department.findFirst({
      where: { id: dto.departmentId, name: { not: 'Арендаторы' } },
      select: { id: true },
    });
    if (!department)
      throw new BadRequestException('Выберите существующее подразделение.');

    const hashed = await bcrypt.hash(dto.password, 10);
    await this.prisma.user.create({
      data: {
        email,
        password: hashed,
        name: dto.name.trim(),
        role: 'NONE',
        isActive: false,
        person: {
          create: {
            name: dto.name.trim(),
            department: { connect: { id: department.id } },
            position: dto.position?.trim() || null,
            status: 'active',
            portal: false,
          },
        },
      },
    });
    return { status: 'pending' as const };
  }

  async login(dto: LoginDto) {
    const devFreeLogin =
      this.configService.get<string>('DEV_FREE_LOGIN') === 'true';

    const identifier = dto.email.trim();
    if (dto.demo) {
      const key = identifier.toLowerCase().replace(/@azia\.local$/, '');
      const demo =
        Object.prototype.hasOwnProperty.call(DEMO_ACCOUNTS, key) &&
        identifier.toLowerCase() === `${key}@azia.local`
          ? DEMO_ACCOUNTS[key]
          : undefined;
      if (
        !devFreeLogin ||
        !demo ||
        this.configService.get('AZIA_TRAINING_STAND') === 'true'
      )
        throw new UnauthorizedException('Демо-вход недоступен');
      const account = await this.prisma.user.upsert({
        where: { email: key + DEMO_DOMAIN },
        update: {},
        create: {
          email: key + DEMO_DOMAIN,
          name: `Демо · ${demo.name}`,
          role: demo.role,
          password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
          // Inactive accounts are excluded from real signing routes and directories.
          isActive: false,
        },
      });
      if (account.personId || account.isActive || account.role !== demo.role)
        throw new UnauthorizedException(
          'Демо-профиль не должен быть связан с сотрудником',
        );
      return this.buildAuthResponse(account, true);
    }
    const user = await this.prisma.user.findUnique({
      where: identifier.includes('@')
        ? { email: identifier }
        : { login: identifier.toLowerCase() },
      include: { person: { select: { departmentId: true } } },
    });

    if (!user || isDemoAccount(user.email)) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Account is disabled');
    }

    return this.buildAuthResponse(user);
  }

  async switchTestWorkflowRole(userId: string, role: UserRole) {
    const organization = testWorkflowOrganization();
    if (!organization || !testWorkflowRoles.includes(role))
      throw new UnauthorizedException('Учебная роль недоступна');
    const scope = testWorkflowAccount(organization);
    const actor = await this.prisma.user.count({
      where: { ...scope, id: userId },
    });
    if (!actor) throw new UnauthorizedException('Учебная роль недоступна');
    const targets = await this.prisma.user.findMany({
      where: { ...scope, role },
      include: { person: { select: { departmentId: true } } },
      take: 2,
    });
    if (targets.length !== 1)
      throw new BadRequestException(
        'Для этой учебной роли нужен один действующий тестовый аккаунт',
      );
    const response = this.buildAuthResponse(targets[0]);
    return { ...response, user: { ...response.user, testWorkflow: true } };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { person: { select: { departmentId: true } } },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    const organization = testWorkflowOrganization();
    const testWorkflow =
      organization && user.personId && user.isActive
        ? !!(await this.prisma.user.count({
            where: { ...testWorkflowAccount(organization), id: userId },
          }))
        : false;
    return {
      id: user.id,
      email: user.email,
      login: user.login,
      mustChangePassword: user.mustChangePassword,
      name: user.name,
      role: user.role,
      isActive: user.isActive,
      isDemo: isDemoAccount(user.email),
      testWorkflow,
      personId: user.personId,
      departmentId: user.person?.departmentId ?? null,
      permissions: permissionsForRole(user.role),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { person: { select: { departmentId: true } } },
    });
    if (
      !user?.isActive ||
      !(await bcrypt.compare(dto.currentPassword, user.password))
    )
      throw new BadRequestException('Текущий пароль указан неверно.');
    if (dto.newPassword === dto.currentPassword)
      throw new BadRequestException(
        'Новый пароль должен отличаться от текущего.',
      );
    if (Buffer.byteLength(dto.newPassword, 'utf8') > 72)
      throw new BadRequestException('Пароль должен занимать не более 72 байт.');
    const password = await bcrypt.hash(dto.newPassword, 10);
    // Compare the old hash too: a concurrent password change invalidates this operation.
    const result = await this.prisma.user.updateMany({
      where: { id: userId, password: user.password, isActive: true },
      data: {
        password,
        mustChangePassword: false,
        credentialVersion: { increment: 1 },
      },
    });
    if (!result.count)
      throw new BadRequestException('Пароль уже изменён. Повторите вход.');
    return this.buildAuthResponse({
      ...user,
      mustChangePassword: false,
      credentialVersion: user.credentialVersion + 1,
    });
  }

  private buildAuthResponse(
    user: {
      id: string;
      email: string;
      login?: string | null;
      mustChangePassword?: boolean;
      credentialVersion?: number;
      role: string;
      name: string;
      personId?: string | null;
      person?: { departmentId: string | null } | null;
    },
    demo = false,
  ) {
    const payload: JwtPayload = {
      ...(demo ? { demo: true } : {}),
      sub: user.id,
      credentialVersion: user.credentialVersion ?? 0,
      email: user.email,
      role: user.role as JwtPayload['role'],
    };

    return {
      access_token: this.jwtService.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        login: user.login ?? null,
        mustChangePassword: user.mustChangePassword ?? false,
        isActive: !demo,
        isDemo: demo,
        name: user.name,
        role: user.role,
        personId: user.personId ?? null,
        departmentId: user.person?.departmentId ?? null,
        permissions: permissionsForRole(user.role as UserRole),
      },
    };
  }
}
