import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as bcrypt from 'bcrypt';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { assertLeaderAssignment, lockLeadership } from './leadership';
import { randomBytes } from 'node:crypto';
import { DEMO_DOMAIN, isDemoAccount } from '../auth/demo-accounts';
import { leaderDepartmentIds } from '../auth/data-scope';

const userSelect: Prisma.UserSelect = {
  id: true,
  email: true,
  login: true,
  mustChangePassword: true,
  name: true,
  role: true,
  isActive: true,
  personId: true,
  managedOrganizationId: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  private requireDirector(actor: RequestUser) {
    if (actor.role !== 'DIRECTOR')
      throw new ForbiddenException(
        'Пользователями и ролями управляет только гендиректор',
      );
  }

  findAll() {
    return this.prisma.user.findMany({
      where: { NOT: { email: { endsWith: DEMO_DOMAIN } } },
      select: {
        ...userSelect,
        person: {
          select: {
            id: true,
            name: true,
            departmentId: true,
            department: { select: { name: true } },
          },
        },
      },
    });
  }

  async findAssignable(user?: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    return this.prisma.user.findMany({
      where: {
        isActive: true,
        ...(ids === null ? {} : { person: { departmentId: { in: [...ids] } } }),
      },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return user;
  }

  async create(dto: CreateUserDto, actor: RequestUser) {
    this.requireDirector(actor);
    if (isDemoAccount(dto.email))
      throw new BadRequestException('Этот адрес зарезервирован для демо-входа');
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const hashed = await bcrypt.hash(dto.password, 10);
    return this.prisma.$transaction(async (tx) => {
      await lockLeadership(tx);
      await assertLeaderAssignment(tx, {
        role: dto.role || 'NONE',
        isActive: dto.isActive ?? true,
        personId: dto.personId || null,
      });
      const created = await tx.user.create({
        data: {
          email: dto.email,
          password: hashed,
          name: dto.name,
          role: dto.role ?? 'NONE',
          isActive: dto.isActive ?? true,
          personId: dto.personId,
        },
        select: userSelect,
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          role: actor.role,
          type: 'USER',
          object: created.id,
          action: JSON.stringify({
            created: {
              role: created.role,
              isActive: created.isActive,
              personId: created.personId,
            },
          }),
          departmentId: actor.departmentId,
        },
      });
      return created;
    });
  }

  async update(id: string, dto: UpdateUserDto, actor: RequestUser) {
    this.requireDirector(actor);
    if (dto.email && isDemoAccount(dto.email))
      throw new BadRequestException('Этот адрес зарезервирован для демо-входа');
    const { departmentId, ...accountChanges } = dto;
    const data: Prisma.UserUncheckedUpdateInput = { ...accountChanges };
    if (dto.password) {
      data.password = await bcrypt.hash(dto.password, 10);
      data.mustChangePassword = true;
      data.credentialVersion = { increment: 1 };
    }
    if (
      actor.userId === id &&
      (dto.role ||
        dto.isActive === false ||
        dto.personId !== undefined ||
        departmentId !== undefined)
    )
      throw new ForbiddenException(
        'Нельзя менять собственные права и привязку.',
      );
    return this.prisma.$transaction(
      async (tx) => {
        await lockLeadership(tx);
        const before = await tx.user.findUnique({
          where: { id },
          select: userSelect,
        });
        if (!before)
          throw new NotFoundException(`User with id ${id} not found`);
        if (isDemoAccount(before.email))
          throw new BadRequestException(
            'Демо-профиль нельзя привязывать к сотруднику или изменять',
          );
        if (before.isActive && dto.isActive === false)
          data.credentialVersion = { increment: 1 };
        const removesDirector =
          before.role === 'DIRECTOR' &&
          before.isActive &&
          ((dto.role !== undefined && dto.role !== 'DIRECTOR') ||
            dto.isActive === false);
        if (removesDirector) {
          const activeDirectors = await tx.user.count({
            where: { role: 'DIRECTOR', isActive: true },
          });
          if (activeDirectors <= 1)
            throw new BadRequestException(
              'Нельзя отключить или понизить последнего активного гендиректора.',
            );
        }
        const targetPersonId =
          dto.personId === undefined ? before.personId : dto.personId;
        let previousDepartmentId: string | null | undefined;
        if (departmentId !== undefined) {
          if (!targetPersonId)
            throw new BadRequestException(
              'Выберите сотрудника для назначения подразделения',
            );
          previousDepartmentId = (
            await tx.person.findUniqueOrThrow({
              where: { id: targetPersonId },
              select: { departmentId: true },
            })
          ).departmentId;
          await tx.person.update({
            where: { id: targetPersonId },
            data: { departmentId },
          });
        }
        await assertLeaderAssignment(tx, {
          id,
          role: dto.role ?? before.role,
          isActive: dto.isActive ?? before.isActive,
          personId: dto.personId === undefined ? before.personId : dto.personId,
          managedOrganizationId:
            dto.role && dto.role !== 'BRANCH_DIRECTOR'
              ? null
              : before.managedOrganizationId,
        });
        const updated = await tx.user.update({
          where: { id },
          data:
            dto.role &&
            dto.role !== 'BRANCH_DIRECTOR' &&
            before.managedOrganizationId
              ? { ...data, managedOrganizationId: null }
              : data,
          select: userSelect,
        });
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            role: actor.role,
            type: 'USER',
            object: id,
            action: JSON.stringify({
              before: {
                role: before.role,
                isActive: before.isActive,
                personId: before.personId,
                ...(departmentId !== undefined
                  ? { departmentId: previousDepartmentId }
                  : {}),
              },
              after: {
                role: updated.role,
                isActive: updated.isActive,
                personId: updated.personId,
                ...(departmentId !== undefined ? { departmentId } : {}),
              },
            }),
            departmentId: actor.departmentId,
          },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async resetPassword(id: string, actor: RequestUser) {
    this.requireDirector(actor);
    if (id === actor.userId)
      throw new ForbiddenException(
        'Для своего аккаунта используйте смену пароля в профиле.',
      );
    const temporaryPassword = randomBytes(15).toString('base64url');
    const password = await bcrypt.hash(temporaryPassword, 10);
    await this.prisma.$transaction(async (tx) => {
      const account = await tx.user.findUnique({
        where: { id },
        select: { id: true, email: true },
      });
      if (!account) throw new NotFoundException('Учётная запись не найдена');
      if (isDemoAccount(account.email))
        throw new BadRequestException('Пароль демо-профиля не изменяется');
      await tx.user.update({
        where: { id },
        data: {
          password,
          mustChangePassword: true,
          credentialVersion: { increment: 1 },
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.userId,
          role: actor.role,
          type: 'USER',
          object: id,
          action: JSON.stringify({ passwordReset: true }),
          departmentId: actor.departmentId,
        },
      });
    });
    return { temporaryPassword };
  }

  async remove(id: string, actor: RequestUser) {
    this.requireDirector(actor);
    if (actor.userId === id)
      throw new ForbiddenException(
        'Нельзя удалить собственную учётную запись.',
      );
    return this.prisma.$transaction(
      async (tx) => {
        const before = await tx.user.findUnique({
          where: { id },
          select: userSelect,
        });
        if (!before)
          throw new NotFoundException(`User with id ${id} not found`);
        if (isDemoAccount(before.email))
          throw new BadRequestException(
            'Демо-профиль нельзя удалить через список сотрудников',
          );
        if (
          before.role === 'DIRECTOR' &&
          before.isActive &&
          (await tx.user.count({
            where: { role: 'DIRECTOR', isActive: true },
          })) <= 1
        )
          throw new BadRequestException(
            'Нельзя удалить последнего активного гендиректора.',
          );
        const deleted = await tx.user.delete({
          where: { id },
          select: userSelect,
        });
        await tx.auditLog.create({
          data: {
            userId: actor.userId,
            role: actor.role,
            type: 'USER',
            object: id,
            action: JSON.stringify({
              deleted: {
                role: before.role,
                isActive: before.isActive,
                personId: before.personId,
              },
            }),
            departmentId: actor.departmentId,
          },
        });
        return deleted;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}
