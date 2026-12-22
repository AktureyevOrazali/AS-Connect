import { stat } from 'fs/promises';
import { basename, join } from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { uploadsRoot } from '../common/paths';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
import { dataScopeForUser, departmentIdsForScope } from '../auth/data-scope';
import { additionalTripParticipants, tripPersonIds } from './trip-participants';
import { signedVacationOrder } from '../vacations/vacation-order';
import type {
  SubmissionDocument,
  SubmissionIssue,
} from './submission-validation';

export type CheckDocument = SubmissionDocument & {
  id: string;
  personId: string;
  person: {
    name: string;
    status?: string | null;
    departmentId?: string | null;
  };
};
export async function submissionContextIssues(
  db: PrismaService,
  doc: CheckDocument,
  user: RequestUser,
): Promise<SubmissionIssue[]> {
  const issues: SubmissionIssue[] = [];
  const files = [
    ...new Map(
      doc.attachments
        .filter(
          (file) =>
            file.fileName &&
            !['.', '..'].includes(file.fileName) &&
            basename(file.fileName) === file.fileName &&
            !/[\\/]/.test(file.fileName) &&
            file.path === `/uploads/${file.fileName}`,
        )
        .map((file) => [file.fileName, file]),
    ).values(),
  ];
  const fileIssues = await Promise.all(
    files.map(async (file) => {
      const info = await stat(join(uploadsRoot, file.fileName)).catch(
        () => null,
      );
      return !info?.isFile() || info.size === 0 || info.size > 20 * 1024 * 1024
        ? {
            code: 'attachment.unavailable',
            field: 'attachments',
            message: `Вложение «${file.originalName}» недоступно, пустое или превышает 20 МБ. Загрузите его заново.`,
          }
        : null;
    }),
  );
  issues.push(...fileIssues.flatMap((issue) => (issue ? [issue] : [])));
  const people = tripPersonIds(doc);
  if (doc.type === 'TRIP' && people.some((id) => id !== doc.personId)) {
    let allowedDepartments: readonly string[] | undefined;
    if (['MANAGER', 'BRANCH_DIRECTOR'].includes(user.role))
      allowedDepartments =
        departmentIdsForScope(
          dataScopeForUser(user),
          await db.department.findMany({
            select: { id: true, parentId: true, organizationId: true },
          }),
        ) || [];
    const available = await db.person.findMany({
      where: {
        id: { in: people },
        status: { not: 'fired' },
        ...(user.role === 'NONE' ? { user: { id: user.userId } } : {}),
        ...(allowedDepartments
          ? { departmentId: { in: [...allowedDepartments] } }
          : {}),
      },
      select: { id: true },
    });
    if (available.length !== people.length) {
      issues.push({
        code: 'trip.people.scope',
        field: 'tripEmployees',
        message:
          'В командировке есть недоступные или уволенные сотрудники. Проверьте список участников.',
      });
      return issues;
    }
  }
  const kind = (doc.data as { kind?: string } | null)?.kind;
  if (
    !['TRIP', 'LEAVE'].includes(doc.type) ||
    (doc.type === 'LEAVE' && kind === 'другое') ||
    !doc.startDate ||
    !doc.endDate ||
    !Number.isFinite(doc.startDate.getTime()) ||
    !Number.isFinite(doc.endDate.getTime()) ||
    doc.endDate < doc.startDate
  )
    return issues;
  const start = new Date(doc.startDate.toISOString().slice(0, 10));
  const end = new Date(doc.endDate.toISOString().slice(0, 10));
  const endExclusive = new Date(end.getTime() + 86400000);
  const [vacations, documents] = await Promise.all([
    db.vacation.findMany({
      where: {
        personId: { in: people },
        status: { in: ['В отпуске', 'Завершен'] },
        startDate: { lt: endExclusive },
        endDate: { gte: start },
      },
      select: { startDate: true, endDate: true },
    }),
    db.document.findMany({
      where: {
        id: { not: doc.id },
        status: 'Подписан',
        rejected: false,
        signing: { verifiedAt: { not: null } },
        startDate: { lt: endExclusive },
        endDate: { gte: start },
        OR: [
          { type: { in: ['TRIP', 'LEAVE'] }, personId: { in: people } },
          { ...signedVacationOrder, personId: { in: people } },
          ...additionalTripParticipants(people),
        ],
      },
      select: { type: true, startDate: true, endDate: true, data: true },
    }),
  ]);
  const periods = [
    ...vacations,
    ...documents.filter(
      (item) =>
        item.type !== 'LEAVE' ||
        !['другое', 'отпуск', 'без содержания'].includes(
          (item.data as { kind?: string } | null)?.kind || '',
        ),
    ),
  ];
  const conflict = periods[0];
  if (conflict?.startDate && conflict.endDate) {
    const format = (date: Date) =>
      date.toISOString().slice(0, 10).split('-').reverse().join('.');
    issues.push({
      code: 'date.conflict',
      field: 'startDate',
      message: `У сотрудника уже есть подтверждённое отсутствие с ${format(conflict.startDate)} по ${format(conflict.endDate)}. Выберите другой период.`,
    });
  }
  return issues;
}
