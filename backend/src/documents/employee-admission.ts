import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { jsonFields } from './personnel-workflow';
import { employeeProfile } from './employee-profile';

/** Called only inside the final verified signature transaction. */
export async function completeEmployeeAdmission(
  tx: Prisma.TransactionClient,
  doc: {
    id: string;
    type: string;
    personId: string;
    departmentId: string;
    authorId: string;
    data: unknown;
    startDate: Date | null;
  },
  signedAt: Date,
) {
  if (doc.type !== 'HR_CHANGE' || jsonFields(doc.data).hrKind !== 'HIRE')
    return;
  await tx.$queryRaw`SELECT id FROM "Person" WHERE id = ${doc.personId} FOR UPDATE`;
  const previous = await tx.employeeAdmission.findUnique({
    where: { personId: doc.personId },
  });
  if (previous?.documentId === doc.id) return;
  const person = await tx.person.findUniqueOrThrow({
    where: { id: doc.personId },
    include: { department: true },
  });
  if (previous && person.status !== 'fired')
    throw new BadRequestException(
      'Приём этого сотрудника уже оформлен другим приказом.',
    );
  const data = jsonFields(doc.data);
  if (person.departmentId && person.departmentId !== doc.departmentId)
    throw new BadRequestException(
      'Подразделение сотрудника изменилось. Обновите приказ.',
    );
  const iin =
    typeof data.employeeIin === 'string' ? data.employeeIin.trim() : '';
  if (iin) {
    if (!/^\d{12}$/.test(iin))
      throw new BadRequestException('ИИН должен содержать 12 цифр.');
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${iin}))`;
    if (await tx.person.findFirst({ where: { iin, id: { not: person.id } } }))
      throw new BadRequestException(
        'Этот ИИН уже указан у другого сотрудника.',
      );
  }
  const profile = employeeProfile(data.employeeProfile);
  if (!profile.valid)
    throw new BadRequestException(
      'Проверьте дату рождения и контактные данные сотрудника.',
    );
  if (Object.keys(profile.data).length)
    await tx.dossier.upsert({
      where: { personId: doc.personId },
      create: { personId: doc.personId, ...profile.data },
      update: profile.data,
    });
  const position =
    typeof data.position === 'string' ? data.position : person.position || '';
  const admitted = await tx.person.update({
    where: { id: doc.personId },
    data: {
      hireRequired: false,
      status: 'active',
      departmentId: doc.departmentId,
      ...(iin ? { iin } : {}),
      position,
    },
    include: { department: true },
  });
  await tx.employeeAdmission.upsert({
    where: { personId: doc.personId },
    create: {
      personId: doc.personId,
      documentId: doc.id,
      admittedAt: signedAt,
    },
    update: { documentId: doc.id, admittedAt: signedAt },
  });
  const news = await tx.communityChannel.findFirst({
    where: { type: 'GLOBAL', isNews: true, allowedRoles: { isEmpty: true } },
    orderBy: { id: 'asc' },
  });
  const channel =
    news ||
    (await tx.communityChannel.upsert({
      where: { id: 'company-news' },
      create: {
        id: 'company-news',
        name: 'Новости компании',
        type: 'GLOBAL',
        isNews: true,
      },
      update: {},
    }));
  const start = doc.startDate?.toLocaleDateString('ru-RU', {
    timeZone: 'Asia/Qyzylorda',
  });
  await tx.communityMessage.create({
    data: {
      id: `employee-admission:${doc.id}`,
      channelId: channel.id,
      authorId: doc.authorId,
      text: `В нашей команде новый сотрудник — ${person.name}!\n${[position, admitted.department?.name].filter(Boolean).join(' · ')}${start ? `\nДата приёма: ${start}` : ''}\nДобро пожаловать! Рады работать вместе.`,
    },
  });
  await tx.communityChannel.update({
    where: { id: channel.id },
    data: { updatedAt: signedAt },
  });
}
