import type { SubmissionIssue } from './submission-validation';

type Approver = {
  id: string;
  role: string;
  personId?: string | null;
  person?: { departmentId: string | null } | null;
};
type Department = {
  id: string;
  parentId: string | null;
  organizationId: string;
};

export function hierarchyIssues(
  departmentId: string,
  route: Approver[],
  departments: Department[],
): SubmissionIssue[] {
  if (route.length < 2) return [];
  const first = route[0],
    last = route.at(-1)!;
  const ancestors = (id: string) => {
    const result = new Set<string>();
    let current = departments.find((d) => d.id === id);
    while (current && !result.has(current.id)) {
      result.add(current.id);
      current = departments.find((d) => d.id === current?.parentId);
    }
    return result;
  };
  const firstDepartment = first.person?.departmentId;
  const inScope =
    firstDepartment &&
    (firstDepartment === departmentId ||
      (first.role === 'BRANCH_DIRECTOR' &&
        ancestors(departmentId).has(firstDepartment)));
  if (!['MANAGER', 'BRANCH_DIRECTOR'].includes(first.role) || !inScope)
    return [
      {
        code: 'route.departmentHead',
        field: 'route',
        message:
          'Первый этап должен подписать руководитель отдела сотрудника или руководитель его вышестоящего подразделения. Проверьте привязку руководителя к подразделению.',
      },
    ];
  const lastDepartment = last.person?.departmentId;
  const higher =
    ['DIRECTOR', 'DEPUTY'].includes(last.role) ||
    (last.role === 'BRANCH_DIRECTOR' &&
      lastDepartment &&
      firstDepartment &&
      ancestors(firstDepartment).has(lastDepartment) &&
      (lastDepartment !== firstDepartment || first.role === 'MANAGER')) ||
    (last.role === 'MANAGER' &&
      lastDepartment &&
      firstDepartment &&
      lastDepartment !== firstDepartment &&
      ancestors(firstDepartment).has(lastDepartment));
  return higher
    ? []
    : [
        {
          code: 'route.superior',
          field: 'route',
          message:
            'Последний этап должен подписать вышестоящий руководитель: руководитель родительского подразделения, директор филиала, заместитель или директор.',
        },
      ];
}
