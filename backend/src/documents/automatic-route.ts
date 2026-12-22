import { BadRequestException } from '@nestjs/common';

export type RoutePerson = {
  id: string;
  role: string;
  isActive?: boolean;
  managedOrganizationId?: string | null;
  person?: { departmentId: string | null; status?: string | null } | null;
};
export type RouteDepartment = {
  id: string;
  parentId: string | null;
  organizationId: string;
};

// Classification uses structured document fields, never guesses from free text.
export function finalApprovalRole(
  type: string,
  amount = 0,
  data?: unknown,
): 'HR' | 'ACCOUNTING' {
  const template =
    data && typeof data === 'object' && 'template' in data
      ? data.template
      : undefined;
  return ['ADVANCE', 'TRIP'].includes(type) ||
    (type === 'LETTER' &&
      (amount > 0 ||
        ['purchase', 'payment', 'repair'].includes(String(template))))
    ? 'ACCOUNTING'
    : 'HR';
}

export function automaticRoute(
  departmentId: string,
  finalRole: string,
  people: RoutePerson[],
  departments: RouteDepartment[],
  configured?: string[],
  validateConfiguredLeaders = true,
  optionalLeadership?: { requireDirector: boolean },
) {
  const active = people.filter(
    (p) => p.isActive !== false && p.person && p.person.status !== 'fired',
  );
  const unique = (matches: RoutePerson[], label: string) => {
    if (matches.length !== 1)
      throw new BadRequestException(
        matches.length
          ? `${label}: найдено несколько сотрудников. Гендиректору нужно выбрать подписанта в разделе «Маршруты согласования».`
          : `${label}: нет действующего сотрудника для подписи. Попросите гендиректора проверить назначение роли.`,
      );
    return matches[0];
  };
  const preferred = (matches: RoutePerson[], index: number) => {
    const chosen = matches.find((p) => p.id === configured?.[index]);
    return chosen ? [chosen] : matches;
  };
  const heads = preferred(
    active.filter(
      (p) => p.role === 'MANAGER' && p.person?.departmentId === departmentId,
    ),
    0,
  );
  const head =
    heads.length || !optionalLeadership
      ? unique(heads, 'Руководитель отдела')
      : undefined;
  const ancestors = new Set<string>();
  let node = departments.find((d) => d.id === departmentId);
  const organizationId = node?.organizationId;
  const organizationDirectors = active.filter(
    (p) =>
      p.role === 'BRANCH_DIRECTOR' &&
      p.managedOrganizationId &&
      p.managedOrganizationId === organizationId,
  );
  while (node && !ancestors.has(node.id)) {
    ancestors.add(node.id);
    node = departments.find(
      (d) => d.id === node?.parentId && d.organizationId === organizationId,
    );
  }
  // The nearest ancestor with a division head owns the department.
  let division = organizationDirectors.find((p) => p.id === configured?.[2]);
  for (const id of ancestors) {
    if (division) break;
    const matches = active.filter(
      (p) =>
        p.role === 'BRANCH_DIRECTOR' &&
        !p.managedOrganizationId &&
        p.person?.departmentId === id,
    );
    if (matches.length) {
      division = unique(preferred(matches, 2), 'Директор филиала');
      break;
    }
  }
  if (!division && organizationDirectors.length)
    division = unique(organizationDirectors, 'Директор организации');
  if (!division && optionalLeadership) {
    const directors = active.filter((p) => p.role === 'DIRECTOR');
    if (directors.length) division = unique(directors, 'Генеральный директор');
  }
  if (!division && (!optionalLeadership || optionalLeadership.requireDirector))
    throw new BadRequestException(
      'Не назначен директор для подписи. Проверьте, что у директора есть действующая карточка сотрудника.',
    );
  const final = configured
    ? unique(
        active.filter((p) => p.id === configured[1] && p.role === finalRole),
        'Профильный согласующий',
      )
    : unique(
        active.filter((p) => p.role === finalRole),
        finalRole === 'HR' ? 'Кадровик' : 'Бухгалтер',
      );
  const result = [head, final, division].flatMap((p) => (p ? [p.id] : []));
  if (
    configured &&
    (configured.length !== 3 ||
      (validateConfiguredLeaders &&
        configured.some((id, i) => id !== result[i])))
  )
    throw new BadRequestException(
      'Маршрут: руководитель отдела → кадровик или бухгалтер → директор филиала.',
    );
  if (new Set(result).size !== result.length)
    throw new BadRequestException(
      'Каждый этап должен подписывать отдельный сотрудник.',
    );
  return result;
}

export function branchDirector(
  departmentId: string,
  people: RoutePerson[],
  departments: RouteDepartment[],
  preferredId?: string,
): string {
  let node = departments.find((d) => d.id === departmentId);
  const organization = node?.organizationId;
  const organizationDirectors = people.filter(
    (p) =>
      p.isActive !== false &&
      p.role === 'BRANCH_DIRECTOR' &&
      p.person &&
      p.person.status !== 'fired' &&
      p.managedOrganizationId &&
      p.managedOrganizationId === organization,
  );
  const preferred = organizationDirectors.find((p) => p.id === preferredId);
  if (preferred) return preferred.id;
  const visited = new Set<string>();
  while (node && !visited.has(node.id)) {
    visited.add(node.id);
    const matches = people.filter(
      (p) =>
        p.isActive !== false &&
        p.role === 'BRANCH_DIRECTOR' &&
        !p.managedOrganizationId &&
        p.person?.status !== 'fired' &&
        p.person?.departmentId === node!.id,
    );
    const preferred = matches.find((p) => p.id === preferredId);
    if (preferred) return preferred.id;
    if (matches.length === 1) return matches[0].id;
    if (matches.length > 1)
      throw new BadRequestException(
        'Выберите директора филиала в маршруте согласования.',
      );
    node = departments.find(
      (d) => d.id === node?.parentId && d.organizationId === organization,
    );
  }
  if (organizationDirectors.length === 1) return organizationDirectors[0].id;
  if (organizationDirectors.length > 1)
    throw new BadRequestException(
      'Выберите директора организации в маршруте согласования.',
    );
  throw new BadRequestException('Не назначен директор филиала.');
}
