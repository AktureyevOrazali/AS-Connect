import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { descendantsOf, leaderDepartmentIds } from '../auth/data-scope';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user?: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    return this.prisma.department.findMany({
      where: ids === null ? {} : { id: { in: [...ids] } },
      include: {
        organization: { select: { id: true, name: true } },
        parent: ids === null ? { select: { id: true, name: true } } : false,
        _count: {
          select: {
            people: true,
            children: ids === null ? true : { where: { id: { in: [...ids] } } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findTree(user?: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    const departments = await this.prisma.department.findMany({
      where: ids === null ? {} : { id: { in: [...ids] } },
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
    type Node = (typeof departments)[number] & { children: Node[] };
    const nodes = new Map<string, Node>(
      departments.map((department) => [
        department.id,
        { ...department, children: [] },
      ]),
    );
    const roots: Node[] = [];
    for (const node of nodes.values()) {
      const parent = node.parentId ? nodes.get(node.parentId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    return roots;
  }

  async findOne(id: string, user?: RequestUser) {
    const ids = await leaderDepartmentIds(user, this.prisma);
    const department = await this.prisma.department.findUnique({
      where: {
        id,
        ...(ids === null ? {} : { AND: [{ id: { in: [...ids] } }] }),
      },
      include: {
        organization: { select: { id: true, name: true } },
        parent: ids === null ? { select: { id: true, name: true } } : false,
        children: {
          where: ids === null ? {} : { id: { in: [...ids] } },
          select: { id: true, name: true },
        },
      },
    });
    if (!department) {
      throw new NotFoundException(`Department with id ${id} not found`);
    }
    return department;
  }

  async create(dto: CreateDepartmentDto) {
    return this.prisma.$transaction(
      async (tx) => {
        await this.validateParent(tx, dto.organizationId, dto.parentId);
        return tx.department.create({ data: dto });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const department = await tx.department.findUnique({ where: { id } });
        if (!department)
          throw new NotFoundException('Подразделение не найдено');
        const organizationId = dto.organizationId ?? department.organizationId;
        const parentId =
          dto.parentId === undefined ? department.parentId : dto.parentId;
        await this.validateParent(tx, organizationId, parentId, id);
        if (organizationId !== department.organizationId) {
          const tree = await tx.department.findMany({
            where: { organizationId: department.organizationId },
            select: { id: true, parentId: true },
          });
          const descendants = descendantsOf(id, tree).filter(
            (childId) => childId !== id,
          );
          if (descendants.length) {
            await tx.department.updateMany({
              where: { id: { in: descendants } },
              data: { organizationId },
            });
          }
        }
        return tx.department.update({ where: { id }, data: dto });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.department.delete({ where: { id } });
  }

  private async validateParent(
    tx: Prisma.TransactionClient,
    organizationId: string,
    parentId?: string | null,
    id?: string,
  ) {
    const visited = new Set<string>();
    let current = parentId;
    while (current) {
      if (current === id || visited.has(current)) {
        throw new BadRequestException(
          'Иерархия подразделений не может содержать цикл',
        );
      }
      visited.add(current);
      const parent = await tx.department.findUnique({
        where: { id: current },
        select: { organizationId: true, parentId: true },
      });
      if (!parent)
        throw new NotFoundException('Родительское подразделение не найдено');
      if (parent.organizationId !== organizationId) {
        throw new BadRequestException(
          'Подразделения должны относиться к одной организации',
        );
      }
      current = parent.parentId;
    }
  }
}
