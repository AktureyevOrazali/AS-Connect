import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type EnbekRequest } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { portalCalendarDate } from '../common/portal-time';
import { PrismaService } from '../prisma/prisma.service';
import { EnbekImportDto, EnbekSubmitDto } from './dto/enbek.dto';
import { ENBEK_DEPARTMENT_NAME } from './enbek-department';
import {
  ENBEK_URL,
  checkSignedRequest,
  enbekRequestXml,
  isActiveEnbekContract,
  readEnbekContracts,
  verifyEnbekEnrollment,
  type EnbekContractData,
} from './enbek-protocol';

const ENBEK_HISTORY_START = '1900-01-01';

function expiresText(expiresAt: Date) {
  return expiresAt.toISOString().replace('.000Z', '+00:00');
}

function enrollmentFields(request: EnbekRequest) {
  return {
    code: 'connect_enbek_signer',
    bin: request.employerBin,
    nonce: request.id,
    expires: expiresText(request.expiresAt),
  };
}

function importFields(request: {
  employerBin: string;
  periodBegin: string;
  periodEnd: string;
}) {
  return {
    code: '001',
    bin: request.employerBin,
    beginContractDate: request.periodBegin,
    endContractDate: request.periodEnd,
  };
}

function isCalendarDate(value: string) {
  const time = Date.parse(value);
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}

function contractText(contract: EnbekContractData, key: string) {
  const value = contract.data[key];
  return typeof value === 'string' ? value.trim() : '';
}

type Employee = {
  id: string;
  iin: string | null;
  departmentId: string | null;
};

@Injectable()
export class EnbekService {
  constructor(
    private readonly db: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async prepareEnrollment(organizationId: string, user: RequestUser) {
    if (user.role !== 'DIRECTOR') throw new ForbiddenException();
    const employerBin = await this.checkEmployer(this.db, organizationId);
    const request = await this.prepare({ organizationId, employerBin }, user);
    return {
      requestId: request.id,
      xml: enbekRequestXml(enrollmentFields(request)),
    };
  }

  async prepareImport(dto: EnbekImportDto, user: RequestUser) {
    const period =
      dto.periodBegin == null && dto.periodEnd == null
        ? { periodBegin: ENBEK_HISTORY_START, periodEnd: portalCalendarDate() }
        : dto;
    if (
      !period.periodBegin ||
      !period.periodEnd ||
      !isCalendarDate(period.periodBegin) ||
      !isCalendarDate(period.periodEnd) ||
      period.periodBegin > period.periodEnd
    ) {
      throw new BadRequestException('Укажите корректный период договоров.');
    }
    const employerBin = await this.checkEmployer(this.db, dto.organizationId);
    const departmentId = user.role === 'DIRECTOR' ? null : user.departmentId;
    await this.checkImportScope(
      this.db,
      dto.organizationId,
      departmentId,
      user,
    );
    const fields = {
      employerBin,
      periodBegin: period.periodBegin,
      periodEnd: period.periodEnd,
    };
    const request = await this.prepare(
      { organizationId: dto.organizationId, departmentId, ...fields },
      user,
    );
    return {
      requestId: request.id,
      xml: enbekRequestXml(importFields(fields)),
    };
  }

  async enroll(dto: EnbekSubmitDto, user: RequestUser) {
    if (user.role !== 'DIRECTOR') throw new ForbiddenException();
    const request = await this.pendingRequest(dto.requestId, user);
    if (request.periodBegin || request.periodEnd)
      throw new BadRequestException('Ожидался запрос подключения ЭЦП.');
    const fields = enrollmentFields(request);
    checkSignedRequest(dto.signedXml, fields);
    await this.checkEmployer(
      this.db,
      request.organizationId,
      request.employerBin,
    );
    await this.claimRequest(request);
    const reply = await this.send({
      operation: 'enroll_signer',
      request_id: request.id,
      employer_bin: request.employerBin,
      nonce: fields.nonce,
      expires_text: fields.expires,
      signed_xml: dto.signedXml,
    });
    verifyEnbekEnrollment(reply, request);
    return { enrolled: true };
  }

  async importContracts(dto: EnbekSubmitDto, user: RequestUser) {
    const pending = await this.pendingRequest(dto.requestId, user);
    const { departmentId, periodBegin, periodEnd } = pending;
    if (!periodBegin || !periodEnd) {
      throw new BadRequestException('Ожидался запрос загрузки договоров.');
    }
    const request = { ...pending, departmentId, periodBegin, periodEnd };
    checkSignedRequest(dto.signedXml, importFields(request));
    await this.checkEmployer(
      this.db,
      request.organizationId,
      request.employerBin,
    );
    await this.checkImportScope(
      this.db,
      request.organizationId,
      departmentId,
      user,
    );
    await this.claimRequest(request);
    const reply = await this.send({
      request_id: request.id,
      employer_bin: request.employerBin,
      period_begin: periodBegin,
      period_end: periodEnd,
      signed_xml: dto.signedXml,
    });
    const contracts = readEnbekContracts(reply, request);
    return this.saveContracts(request, contracts, user);
  }

  private async prepare(
    data: Pick<EnbekRequest, 'organizationId' | 'employerBin'> &
      Partial<Pick<EnbekRequest, 'departmentId' | 'periodBegin' | 'periodEnd'>>,
    user: RequestUser,
  ) {
    const now = new Date();
    const expiresAt = new Date(
      Math.floor(now.getTime() / 1000) * 1000 + 600_000,
    );
    await this.db.enbekRequest.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    return this.db.enbekRequest.create({
      data: { ...data, id: randomUUID(), userId: user.userId, expiresAt },
    });
  }

  private async pendingRequest(id: string, user: RequestUser) {
    const request = await this.db.enbekRequest.findFirst({
      where: { id, userId: user.userId, expiresAt: { gt: new Date() } },
    });
    if (!request) this.expiredRequest();
    return request;
  }

  private async claimRequest(request: EnbekRequest) {
    const { count } = await this.db.enbekRequest.deleteMany({
      where: { id: request.id, expiresAt: { gt: new Date() } },
    });
    if (count !== 1) this.expiredRequest();
  }

  private expiredRequest(): never {
    throw new BadRequestException(
      'Запрос Enbek истёк или уже использован. Подпишите новый запрос.',
    );
  }

  private async checkEmployer(
    tx: Prisma.TransactionClient,
    organizationId: string,
    expectedBin?: string,
  ) {
    const organization = await tx.organization.findUnique({
      where: { id: organizationId },
      select: { bin: true },
    });
    const bin = organization?.bin;
    if (!bin || !/^\d{12}$/.test(bin) || (expectedBin && bin !== expectedBin)) {
      throw new BadRequestException(
        'Проверьте БИН организации или ИИН владельца ИП в справочнике.',
      );
    }
    if ((await tx.organization.count({ where: { bin } })) !== 1) {
      throw new ConflictException(
        'БИН или ИИН работодателя указан у нескольких организаций.',
      );
    }
    return bin;
  }

  private async checkImportScope(
    tx: Prisma.TransactionClient,
    organizationId: string,
    departmentId: string | null,
    user: RequestUser,
  ) {
    if (user.role === 'DIRECTOR') return;
    if (!departmentId || user.departmentId !== departmentId) {
      throw new ForbiddenException('Загрузка в эту организацию недоступна.');
    }
    const department = await tx.department.findFirst({
      where: { id: departmentId, organizationId },
      select: { id: true },
    });
    if (!department)
      throw new ForbiddenException('Загрузка в эту организацию недоступна.');
  }

  private async getImportDepartmentId(
    tx: Prisma.TransactionClient,
    organizationId: string,
  ) {
    const fields = {
      organizationId,
      name: ENBEK_DEPARTMENT_NAME,
      parentId: null,
    };
    const existing = await tx.department.findFirst({
      where: fields,
      orderBy: { id: 'asc' },
      select: { id: true },
    });
    const department =
      existing ??
      (await tx.department.create({
        data: fields,
        select: { id: true },
      }));
    return department.id;
  }

  private async send(body: Record<string, string>): Promise<unknown> {
    if (this.config.get('AZIA_TRAINING_STAND') === 'true') {
      throw new ForbiddenException('Enbek отключён на учебном стенде.');
    }
    let response: Response;
    let reply: unknown;
    try {
      response = await fetch(
        this.config.get<string>('ENBEK_GATEWAY_URL') || ENBEK_URL,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify(body),
          redirect: 'error',
          signal: AbortSignal.timeout(45_000),
        },
      );
      reply = await response.json().catch(() => null);
    } catch {
      throw new BadGatewayException(
        'Шлюз 1С для Enbek недоступен. Проверьте доступ сервера приложения к публикации 1С.',
      );
    }
    const code =
      reply && typeof reply === 'object' && 'error' in reply
        ? reply.error
        : undefined;
    if (code === 'ENBEK_SIGNER_NOT_ALLOWED_FOR_BIN') {
      throw new ForbiddenException(
        'ЭЦП не подключена для выбранной организации или принадлежит другому работодателю.',
      );
    }
    if (code === 'ENBEK_RESPONSE_SCHEMA_FAILED') {
      throw new BadGatewayException(
        'Ответ Enbek не прошёл проверку схемы в 1С. Импорт не выполнен.',
      );
    }
    if (response.status === 403 && !code) {
      throw new BadGatewayException(
        'Серверу приложения запрещён доступ к публикации 1С (HTTP 403).',
      );
    }
    if (!response.ok || code || !reply) {
      const detail =
        typeof code === 'string' && /^ENBEK_[A-Z0-9_]{1,80}$/.test(code)
          ? ` · ${code}`
          : '';
      throw new BadGatewayException(
        `Шлюз 1С отклонил запрос Enbek (HTTP ${response.status}${detail}).`,
      );
    }
    return reply;
  }

  private async saveContracts(
    request: EnbekRequest,
    contracts: EnbekContractData[],
    user: RequestUser,
  ) {
    const { organizationId, departmentId } = request;
    const today = portalCalendarDate();
    const byIin = new Map<string, EnbekContractData[]>();
    const inactive = new Map<string, EnbekContractData>();
    for (const contract of contracts) {
      if (!isActiveEnbekContract(contract.data, today)) {
        inactive.set(contract.id, contract);
        continue;
      }
      const group = byIin.get(contract.iin) ?? [];
      group.push(contract);
      byIin.set(contract.iin, group);
    }
    const iins = [...byIin.keys()];
    const emptyResult = {
      created: 0,
      updated: 0,
      contracts: 0,
      skipped: 0,
      inactive: inactive.size,
    };
    if (!contracts.length) return emptyResult;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(
          async (tx) => {
            // Serialize import writes for the same employer, including first-time employees.
            await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
            await tx.$queryRaw`SELECT "id" FROM "Department" WHERE "organizationId" = ${organizationId} ORDER BY "id" FOR SHARE`;
            await this.checkEmployer(tx, organizationId, request.employerBin);
            await this.checkImportScope(tx, organizationId, departmentId, user);
            if (inactive.size) {
              // Refresh only existing history so terminated contracts disappear from the active card.
              const personScope = {
                department: { organizationId },
                ...(user.role !== 'DIRECTOR' ? { departmentId } : {}),
              };
              const saved = await tx.enbekContract.findMany({
                where: {
                  organizationId,
                  contractId: { in: [...inactive.keys()] },
                  person: personScope,
                },
                select: { contractId: true, employeeIin: true },
              });
              for (const { contractId, employeeIin } of saved) {
                const contract = inactive.get(contractId);
                if (contract?.iin !== employeeIin) continue;
                await tx.enbekContract.updateMany({
                  where: {
                    organizationId,
                    contractId,
                    employeeIin,
                    person: personScope,
                  },
                  data: { data: contract.data },
                });
              }
            }
            if (!iins.length) return emptyResult;
            let newDepartmentId =
              user.role === 'DIRECTOR' ? null : departmentId;
            // Keep one global certificate identity while allowing one Enbek card per employer.
            const identities = await tx.$queryRaw<
              (Employee & { organizationId: string | null })[]
            >`
              SELECT p."id", p."iin", p."departmentId", d."organizationId"
              FROM "Person" p LEFT JOIN "Department" d ON d."id" = p."departmentId"
              WHERE btrim(p."iin") ~ '^[0-9]{12}$' AND btrim(p."iin") IN (${Prisma.join(iins)})
            `;
            const imported = await tx.enbekContract.findMany({
              where: {
                organizationId,
                employeeIin: { in: iins },
                person: { department: { organizationId } },
              },
              distinct: ['employeeIin', 'personId'],
              select: {
                employeeIin: true,
                person: {
                  select: {
                    id: true,
                    iin: true,
                    departmentId: true,
                  },
                },
              },
            });
            const existing = new Map<string, Map<string, Employee>>();
            const addMatch = (iin: string, person: Employee) => {
              const matches = existing.get(iin) ?? new Map<string, Employee>();
              matches.set(person.id, person);
              existing.set(iin, matches);
            };
            const usedIins = new Set<string>();
            for (const identity of identities) {
              const iin = identity.iin!.trim();
              usedIins.add(iin);
              if (identity.organizationId === organizationId)
                addMatch(iin, identity);
            }
            for (const { employeeIin, person } of imported) {
              if (!person.iin?.trim() || person.iin.trim() === employeeIin)
                addMatch(employeeIin, person);
            }
            const result = { ...emptyResult };
            for (const [iin, group] of byIin) {
              const matches = [...(existing.get(iin)?.values() ?? [])];
              const person = matches[0];
              if (
                matches.length > 1 ||
                (person &&
                  user.role !== 'DIRECTOR' &&
                  person.departmentId !== departmentId)
              ) {
                result.skipped++;
                continue;
              }
              group.sort(
                (a, b) =>
                  contractText(b, 'contractDate').localeCompare(
                    contractText(a, 'contractDate'),
                  ) || a.id.localeCompare(b.id),
              );
              const text = (key: string) =>
                group.map((entry) => contractText(entry, key)).find(Boolean);
              const patronname = text('patronname') || text('patronymic');
              const name = [text('surname'), text('firstname'), patronname]
                .filter(Boolean)
                .join(' ');
              const position = text('establishedPost');
              if (!person)
                newDepartmentId ??= await this.getImportDepartmentId(
                  tx,
                  organizationId,
                );
              const personId = person
                ? (
                    await tx.person.update({
                      where: {
                        id: person.id,
                        iin: person.iin,
                        departmentId: person.departmentId,
                      },
                      data: {
                        name: name || undefined,
                        position,
                        hireRequired: false,
                      },
                      select: { id: true },
                    })
                  ).id
                : (
                    await tx.person.create({
                      data: {
                        iin: usedIins.has(iin) ? null : iin,
                        name: name || 'ФИО не указано',
                        position,
                        departmentId: newDepartmentId,
                        hireRequired: false,
                      },
                      select: { id: true },
                    })
                  ).id;
              for (const contract of group) {
                const key = { organizationId, contractId: contract.id };
                const before = await tx.enbekContract.findUnique({
                  where: { organizationId_contractId: key },
                  select: { employeeIin: true },
                });
                if (before && before.employeeIin !== iin) {
                  throw new BadGatewayException(
                    'Enbek вернул договор с изменившимся ИИН сотрудника. Импорт не выполнен.',
                  );
                }
                const data = contract.data as Prisma.InputJsonObject;
                await tx.enbekContract.upsert({
                  where: { organizationId_contractId: key },
                  create: { ...key, personId, employeeIin: iin, data },
                  update: { personId, data },
                });
                result.contracts++;
              }
              if (person) result.updated++;
              else result.created++;
            }
            return result;
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            timeout: 30_000,
          },
        );
      } catch (error) {
        if (
          attempt >= 2 ||
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !['P2034', 'P2002'].includes(error.code)
        )
          throw error;
      }
    }
  }
}
