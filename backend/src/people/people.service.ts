import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { assertLeaderAssignment, lockLeadership } from '../users/leadership';
import { randomBytes } from 'node:crypto';
import { hash } from 'bcrypt';
import { Prisma, UserRole } from '@prisma/client';
import { PeoplePageQueryDto } from './dto/people-page-query.dto';
import { portalCalendarDate } from '../common/portal-time';
import {
  basicEnbekContractFields,
  isActiveEnbekContract,
} from './enbek-protocol';
import { employeeBirthDate } from '../common/employee-birth-date';
import {
  compareDirectoryPeople,
  directoryIdentity,
  directoryPersonSelect,
  employeeIin,
  enbekIdentitySelect,
  fullDirectoryName,
  withEmployeeIin,
} from './employee-iin';
import { ENBEK_DEPARTMENT_NAME } from './enbek-department';

const EXCLUDED_PEOPLE_DEPARTMENTS = ['Арендаторы'];

function canReadIin(user: RequestUser) {
  return user.role === 'DIRECTOR' || user.role === 'HR';
}

type ContractEmploymentFields = {
  organization: { id: string; name: string };
  data: Record<string, string>;
  department: { organizationId: string; name: string } | null;
};

function contractEmployments(contracts: ContractEmploymentFields[]) {
  const employers = new Map<
    string,
    {
      organization: { id: string; name: string };
      positions: Set<string>;
      departments: Set<string>;
    }
  >();
  for (const { organization, data, department } of contracts) {
    const employment = employers.get(organization.id) ?? {
      organization,
      positions: new Set<string>(),
      departments: new Set<string>(),
    };
    const position = data.establishedPost?.trim();
    if (position) employment.positions.add(position);
    const departmentName = department?.name.trim();
    if (
      departmentName &&
      departmentName !== ENBEK_DEPARTMENT_NAME &&
      department?.organizationId === organization.id
    )
      employment.departments.add(departmentName);
    employers.set(organization.id, employment);
  }
  return [...employers.values()]
    .sort((a, b) =>
      a.organization.name.localeCompare(b.organization.name, 'ru'),
    )
    .map(({ organization, positions, departments }) => ({
      organization,
      positions: [...positions].sort((a, b) => a.localeCompare(b, 'ru')),
      departments: [...departments].sort((a, b) => a.localeCompare(b, 'ru')),
    }));
}

@Injectable()
export class PeopleService {
  constructor(private readonly prisma: PrismaService) {}

  private async accessWhere(user: RequestUser) {
    if (user.role === 'DIRECTOR' || user.role === 'HR') return {};
    const scope = dataScopeForUser(user);
    if (scope.kind === 'self')
      return scope.personId ? { id: scope.personId } : { id: '__no_person__' };
    if (scope.kind === 'unassigned') return { id: '__unassigned__' };
    const tree = await this.prisma.department.findMany({
      select: { id: true, parentId: true, organizationId: true },
    });
    const ids = departmentIdsForScope(scope, tree);
    return ids?.length
      ? { departmentId: { in: [...ids] } }
      : { id: '__unassigned__' };
  }

  async findPage(user: RequestUser, query: PeoplePageQueryDto) {
    const privileged = ['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(
      user.role,
    );
    if (query.status === 'fired' && !privileged) throw new ForbiddenException();
    const search = query.search?.trim();
    const showIin = canReadIin(user);
    const directoryScope: Prisma.PersonWhereInput = {
      AND: [
        await this.accessWhere(user),
        { status: query.status === 'fired' ? 'fired' : { not: 'fired' } },
        {
          OR: [
            { departmentId: null },
            { department: { name: { notIn: EXCLUDED_PEOPLE_DEPARTMENTS } } },
          ],
        },
      ],
    };
    const assignmentScope: Prisma.PersonWhereInput = {
      AND: [
        directoryScope,
        ...(query.departmentId ? [{ departmentId: query.departmentId }] : []),
        ...(query.organizationId
          ? [{ department: { organizationId: query.organizationId } }]
          : []),
      ],
    };
    const sourceScope: Prisma.PersonWhereInput = {
      AND: [
        assignmentScope,
        ...(query.source === 'enbek'
          ? [
              {
                OR: [
                  { department: { name: ENBEK_DEPARTMENT_NAME } },
                  { enbekContracts: { some: {} } },
                ],
              },
            ]
          : []),
      ],
    };
    const where: Prisma.PersonWhereInput = {
      AND: [
        sourceScope,
        ...(search
          ? [
              {
                OR: [
                  { name: { contains: search, mode: 'insensitive' as const } },
                  ...(!showIin
                    ? [
                        {
                          position: {
                            contains: search,
                            mode: 'insensitive' as const,
                          },
                        },
                      ]
                    : []),
                  ...(showIin ? [{ iin: { contains: search } }] : []),
                ],
              },
            ]
          : []),
      ],
    };
    if (showIin)
      return this.findGroupedPage(
        query,
        directoryScope,
        assignmentScope,
        sourceScope,
        where,
      );
    const [items, total] = await this.prisma.$transaction(
      [
        this.prisma.person.findMany({
          where,
          skip: (query.page - 1) * query.limit,
          take: query.limit,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          include: {
            department: { include: { organization: true } },
            user: {
              select: {
                id: true,
                role: true,
                managedOrganizationId: true,
              },
            },
          },
        }),
        this.prisma.person.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    return {
      items: items.map((person) => ({ ...person, iin: null })),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  private findGroupedPage(
    query: PeoplePageQueryDto,
    directoryScope: Prisma.PersonWhereInput,
    assignmentScope: Prisma.PersonWhereInput,
    sourceScope: Prisma.PersonWhereInput,
    where: Prisma.PersonWhereInput,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const today = portalCalendarDate();
        // Read identity metadata before pagination, then load photos for the page only.
        const people = await tx.person.findMany({
          where: directoryScope,
          select: {
            ...directoryPersonSelect,
            department: { select: { organizationId: true, name: true } },
            enbekContracts: {
              select: {
                ...enbekIdentitySelect.select,
                data: true,
                organization: { select: { id: true, name: true } },
              },
            },
          },
        });
        const groups = new Map<string, typeof people>();
        const contractsByPerson = new Map<string, ContractEmploymentFields[]>();
        for (const person of people) {
          const iin = employeeIin(person);
          const contracts = person.enbekContracts.filter(
            (contract) =>
              contract.organizationId === person.department?.organizationId &&
              contract.employeeIin === iin &&
              isActiveEnbekContract(contract.data, today),
          );
          contractsByPerson.set(
            person.id,
            contracts.map(({ organization, data }) => ({
              organization,
              data: basicEnbekContractFields(data),
              department: person.department,
            })),
          );
          const key = directoryIdentity(person);
          const group = groups.get(key);
          if (group) group.push(person);
          else groups.set(key, [person]);
        }
        const filteredByAssignment = Boolean(
          query.departmentId || query.organizationId,
        );
        const assignmentIds = filteredByAssignment
          ? new Set(
              (
                await tx.person.findMany({
                  where: assignmentScope,
                  select: { id: true },
                })
              )
                .map(({ id }) => id)
                .filter(
                  (id) =>
                    !query.organizationId ||
                    contractsByPerson
                      .get(id)
                      ?.some(
                        ({ organization }) =>
                          organization.id === query.organizationId,
                      ),
                ),
            )
          : null;
        const search = query.search?.trim();
        const normalizedSearch = search?.toLocaleLowerCase('ru');
        const searchIsIin = Boolean(search && /^\d+$/.test(search));
        const additionalMatches = normalizedSearch
          ? people
              .filter(
                (person) =>
                  (searchIsIin &&
                    employeeIin(person)?.includes(normalizedSearch)) ||
                  contractsByPerson
                    .get(person.id)
                    ?.some(({ data }) =>
                      data.establishedPost
                        ?.toLocaleLowerCase('ru')
                        .includes(normalizedSearch),
                    ),
              )
              .map(({ id }) => id)
          : [];
        const matchingIds =
          search || query.source
            ? new Set(
                (
                  await tx.person.findMany({
                    where: additionalMatches.length
                      ? {
                          OR: [
                            where,
                            {
                              AND: [
                                sourceScope,
                                { id: { in: additionalMatches } },
                              ],
                            },
                          ],
                        }
                      : where,
                    select: { id: true },
                  })
                ).map(({ id }) => id),
              )
            : assignmentIds;

        const entries = [];
        for (const group of groups.values()) {
          if (matchingIds && !group.some(({ id }) => matchingIds.has(id)))
            continue;
          group.sort(compareDirectoryPeople);
          const profile = group[0];
          const assignment = assignmentIds
            ? group.find(({ id }) => assignmentIds.has(id))
            : profile;
          if (!assignment) continue;
          entries.push({
            group,
            profile,
            assignment,
            name: fullDirectoryName(group),
          });
        }
        entries.sort(
          (a, b) =>
            a.name.localeCompare(b.name, 'ru') ||
            a.profile.id.localeCompare(b.profile.id),
        );
        const offset = (query.page - 1) * query.limit;
        const page = entries.slice(offset, offset + query.limit);
        const rows = page.length
          ? await tx.person.findMany({
              where: {
                id: { in: page.map(({ assignment }) => assignment.id) },
              },
              include: {
                department: { include: { organization: true } },
                user: {
                  select: {
                    id: true,
                    role: true,
                    managedOrganizationId: true,
                    isActive: true,
                  },
                },
              },
            })
          : [];
        const photoIds = page.flatMap(({ group, assignment }) =>
          group.filter(({ id }) => id !== assignment.id).map(({ id }) => id),
        );
        const photos = photoIds.length
          ? await tx.person.findMany({
              where: {
                id: { in: photoIds },
                photo: { not: '' },
              },
              select: { id: true, photo: true },
            })
          : [];
        const rowsById = new Map(rows.map((row) => [row.id, row]));
        const photosById = new Map(photos.map(({ id, photo }) => [id, photo]));
        return {
          items: page.map(({ group, profile, assignment, name }) => {
            const row = rowsById.get(assignment.id)!;
            const contracts = group.flatMap(
              ({ id }) => contractsByPerson.get(id) ?? [],
            );
            return {
              ...row,
              iin: employeeIin(assignment),
              contractEmployments: contractEmployments(
                query.organizationId
                  ? contracts.filter(
                      ({ organization }) =>
                        organization.id === query.organizationId,
                    )
                  : contracts,
              ),
              ...(group.length > 1 && {
                profileId: profile.id,
                displayName: name,
                displayPhoto: group
                  .map(({ id }) =>
                    id === row.id ? row.photo : photosById.get(id),
                  )
                  .find(Boolean),
              }),
            };
          }),
          total: entries.length,
          page: query.page,
          limit: query.limit,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async findAll(user: RequestUser, compact = false) {
    const showIin = canReadIin(user);
    const people = await this.prisma.person.findMany({
      where: {
        ...(await this.accessWhere(user)),
        status: { not: 'fired' },
        OR: [
          { departmentId: null },
          { department: { name: { notIn: EXCLUDED_PEOPLE_DEPARTMENTS } } },
        ],
      },
      omit: compact ? { photo: true } : undefined,
      include: {
        enbekContracts: showIin ? enbekIdentitySelect : false,
        department: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            organization: { select: { id: true, name: true } },
            parentId: true,
          },
        },
        user: { select: { id: true, role: true, managedOrganizationId: true } },
      },
    });
    return people.map((person) =>
      showIin ? withEmployeeIin(person) : { ...person, iin: null },
    );
  }

  async findAllFired(user: RequestUser) {
    if (!['ADMIN', 'DIRECTOR', 'DEPUTY', 'HR'].includes(user.role))
      throw new ForbiddenException();
    const showIin = canReadIin(user);
    const people = await this.prisma.person.findMany({
      where: { status: 'fired' },
      include: {
        enbekContracts: showIin ? enbekIdentitySelect : false,
        department: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            organization: { select: { id: true, name: true } },
            parentId: true,
          },
        },
        user: { select: { id: true, role: true, managedOrganizationId: true } },
      },
    });
    return people.map((person) =>
      showIin ? withEmployeeIin(person) : { ...person, iin: null },
    );
  }

  async findOne(id: string, user?: RequestUser) {
    const access = user ? await this.accessWhere(user) : {};
    const person = user
      ? await this.prisma.person.findFirst({
          where: { AND: [{ id }, access] },
          include: {
            department: { include: { organization: true } },
            user: {
              select: { id: true, role: true, managedOrganizationId: true },
            },
            dossier: { select: { notes: true, birthDate: true } },
          },
        })
      : await this.prisma.person.findUnique({
          where: { id },
          include: {
            department: { include: { organization: true } },
            user: {
              select: { id: true, role: true, managedOrganizationId: true },
            },
            dossier: { select: { notes: true, birthDate: true } },
          },
        });
    if (!person) {
      throw new NotFoundException(`Person with id ${id} not found`);
    }
    if (user && !canReadIin(user))
      return {
        ...person,
        iin: null,
        dossier: person.dossier ? { notes: null, birthDate: null } : null,
      };
    return person;
  }

  async findCard(
    id: string,
    user: RequestUser,
    contractOrganizationId?: string,
  ) {
    const person = await this.findOne(id, user);
    if (!canReadIin(user)) return person;
    const organizationId = person.department?.organizationId;
    const identities =
      !person.iin?.trim() && organizationId
        ? await this.prisma.enbekContract.findMany({
            where: { personId: id, organizationId },
            ...enbekIdentitySelect,
          })
        : [];
    const iin = employeeIin({ ...person, enbekContracts: identities });
    const linkedPeople =
      iin && /^\d{12}$/.test(iin)
        ? (
            await this.prisma.person.findMany({
              where: {
                AND: [
                  await this.accessWhere(user),
                  {
                    OR: [
                      { iin },
                      { enbekContracts: { some: { employeeIin: iin } } },
                    ],
                  },
                ],
              },
              select: { ...directoryPersonSelect, photo: true },
            })
          )
            .filter((candidate) => employeeIin(candidate) === iin)
            .sort(compareDirectoryPeople)
        : [];
    const contractAssignments = linkedPeople.flatMap((candidate) =>
      candidate.department?.organizationId
        ? [
            {
              personId: candidate.id,
              organizationId: candidate.department.organizationId,
            },
          ]
        : [],
    );
    if (
      organizationId &&
      !contractAssignments.some(({ personId }) => personId === id)
    )
      contractAssignments.push({ personId: id, organizationId });
    const enbekContracts = contractAssignments.length
      ? await this.prisma.enbekContract.findMany({
          where: {
            OR: contractAssignments,
            employeeIin: iin || undefined,
            ...(contractOrganizationId && {
              organizationId: contractOrganizationId,
            }),
          },
          orderBy: [{ organizationId: 'asc' }, { contractId: 'asc' }],
          select: {
            contractId: true,
            data: true,
            organization: { select: { id: true, name: true } },
            person: {
              select: {
                department: { select: { organizationId: true, name: true } },
              },
            },
          },
        })
      : [];
    const today = portalCalendarDate();
    const activeContracts = enbekContracts
      .filter(({ data }) => isActiveEnbekContract(data, today))
      .map(({ contractId, data, organization, person: { department } }) => ({
        contractId,
        organization,
        department,
        data: basicEnbekContractFields(data),
      }));
    return {
      ...person,
      ...(linkedPeople.length > 1 && {
        name: fullDirectoryName(linkedPeople),
        photo:
          linkedPeople.find(({ photo }) => Boolean(photo))?.photo ??
          person.photo,
      }),
      iin,
      birthDate: employeeBirthDate(person.dossier?.birthDate, iin, today),
      enbekContracts: activeContracts.map(
        ({ contractId, organization, data }) => ({
          contractId,
          organization,
          data,
        }),
      ),
      contractEmployments: contractEmployments(activeContracts),
    };
  }

  async updateStatus(
    id: string,
    status: 'active' | 'fired',
    user?: RequestUser,
  ) {
    await this.findOne(id, user);
    return this.prisma.person.update({
      where: { id },
      data: { status },
    });
  }

  async updateNotes(id: string, notes: string, user?: RequestUser) {
    await this.findOne(id, user);
    return this.prisma.dossier.upsert({
      where: { personId: id },
      create: { personId: id, notes },
      update: { notes },
      select: { notes: true },
    });
  }

  private requireRoleEditor(role: UserRole | undefined, user?: RequestUser) {
    if (role !== undefined && user?.role !== 'DIRECTOR')
      throw new ForbiddenException(
        'Назначать роли может только генеральный директор',
      );
  }

  private assertWriteDepartment(
    departmentId: string | null | undefined,
    user?: RequestUser,
  ) {
    if (
      (user?.role === 'ADMIN' || user?.role === 'DEPUTY') &&
      (!departmentId || departmentId !== user.departmentId)
    )
      throw new ForbiddenException('Выберите своё подразделение сотрудника');
  }

  private async assignRole(
    tx: Prisma.TransactionClient,
    person: { id: string; name: string; departmentId: string | null },
    role: UserRole,
    actor: RequestUser,
    organizationId?: string | null,
  ) {
    const before = await tx.user.findUnique({ where: { personId: person.id } });
    if (organizationId && role !== 'BRANCH_DIRECTOR')
      throw new BadRequestException(
        'Организацию можно назначить только её директору',
      );
    const managedOrganizationId =
      role === 'BRANCH_DIRECTOR'
        ? organizationId === undefined
          ? (before?.managedOrganizationId ?? null)
          : organizationId
        : null;
    if (
      managedOrganizationId &&
      !(await tx.organization.findUnique({
        where: { id: managedOrganizationId },
        select: { id: true },
      }))
    )
      throw new BadRequestException('Выбранная организация не найдена');
    const assignment = { role, managedOrganizationId };
    if (before?.id === actor.userId && role !== before.role)
      throw new ForbiddenException('Нельзя изменить собственную роль');
    if (
      before?.role === 'DIRECTOR' &&
      before.isActive &&
      role !== 'DIRECTOR' &&
      (await tx.user.count({ where: { role: 'DIRECTOR', isActive: true } })) <=
        1
    )
      throw new BadRequestException(
        'Нельзя понизить последнего генерального директора',
      );
    await assertLeaderAssignment(tx, {
      id: before?.id,
      ...assignment,
      isActive: before?.isActive ?? true,
      personId: person.id,
    });
    const temporaryPassword = before
      ? undefined
      : randomBytes(15).toString('base64url');
    const login = 'as-' + person.id.replaceAll('-', '');
    const account = before
      ? await tx.user.update({ where: { id: before.id }, data: assignment })
      : await tx.user.create({
          data: {
            personId: person.id,
            name: person.name,
            ...assignment,
            login,
            email: login + '@accounts.azia.local',
            password: await hash(temporaryPassword!, 10),
            isActive: true,
            mustChangePassword: true,
          },
        });
    await tx.auditLog.create({
      data: {
        userId: actor.userId,
        role: actor.role,
        type: 'USER',
        object: account.id,
        departmentId: person.departmentId,
        action: JSON.stringify({
          personId: person.id,
          beforeRole: before?.role ?? null,
          beforeManagedOrganizationId: before?.managedOrganizationId ?? null,
          ...assignment,
        }),
      },
    });
    return temporaryPassword ? { login, temporaryPassword } : undefined;
  }

  async create(dto: CreatePersonDto, user?: RequestUser) {
    const { role, managedOrganizationId, ...data } = dto;
    this.requireRoleEditor(role, user);
    this.assertWriteDepartment(data.departmentId, user);
    if (managedOrganizationId !== undefined && role === undefined)
      throw new BadRequestException('Выберите роль для назначения организации');
    return this.prisma.$transaction(async (tx) => {
      await lockLeadership(tx);
      const person = await tx.person.create({
        data: { ...data, portal: dto.portal ?? false },
      });
      const accountAccess =
        role !== undefined
          ? await this.assignRole(
              tx,
              person,
              role,
              user!,
              managedOrganizationId,
            )
          : undefined;
      return { ...person, accountAccess };
    });
  }

  async update(id: string, dto: UpdatePersonDto, user?: RequestUser) {
    const { role, managedOrganizationId, ...data } = dto;
    this.requireRoleEditor(role, user);
    if (data.departmentId !== undefined)
      this.assertWriteDepartment(data.departmentId, user);
    if (managedOrganizationId !== undefined && role === undefined)
      throw new BadRequestException('Выберите роль для назначения организации');
    await this.findOne(id, user);
    return this.prisma.$transaction(async (tx) => {
      await lockLeadership(tx);
      const person = await tx.person.update({ where: { id }, data });
      const account = await tx.user.findUnique({ where: { personId: id } });
      if (account && role === undefined)
        await assertLeaderAssignment(tx, account, person.departmentId);
      const accountAccess =
        role !== undefined
          ? await this.assignRole(
              tx,
              person,
              role,
              user!,
              managedOrganizationId,
            )
          : undefined;
      return { ...person, accountAccess };
    });
  }

  async remove(id: string, user?: RequestUser) {
    await this.findOne(id, user);
    return this.prisma.person.delete({ where: { id } });
  }
}
