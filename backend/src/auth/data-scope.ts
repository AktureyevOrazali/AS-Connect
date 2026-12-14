import { UserRole } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';

export type ScopeUser = {
  userId: string;
  role: UserRole;
  personId: string | null;
  departmentId: string | null;
  managedOrganizationId?: string | null;
};

export type DepartmentNode = {
  id: string;
  parentId: string | null;
  organizationId?: string;
};
export type AccessScope =
  | { kind: 'company' }
  | { kind: 'organization'; organizationId: string }
  | { kind: 'department'; departmentId: string; includeDescendants: boolean }
  | { kind: 'self'; userId: string; personId: string | null }
  | { kind: 'unassigned'; userId: string };

export function dataScopeForUser(user: ScopeUser): AccessScope {
  if (user.role === 'DIRECTOR') return { kind: 'company' };
  if (user.role === 'NONE')
    return { kind: 'self', userId: user.userId, personId: user.personId };
  if (user.role === 'BRANCH_DIRECTOR' && user.managedOrganizationId)
    return { kind: 'organization', organizationId: user.managedOrganizationId };
  if (!user.departmentId) return { kind: 'unassigned', userId: user.userId };
  return {
    kind: 'department',
    departmentId: user.departmentId,
    includeDescendants: user.role === 'BRANCH_DIRECTOR',
  };
}

export function departmentIdsForScope(
  scope: AccessScope,
  tree: readonly DepartmentNode[],
): readonly string[] | null {
  if (scope.kind === 'company') return null;
  if (scope.kind === 'organization')
    return tree
      .filter((node) => node.organizationId === scope.organizationId)
      .map((node) => node.id);
  if (scope.kind !== 'department') return [];
  if (!scope.includeDescendants) return [scope.departmentId];
  return descendantsOf(scope.departmentId, tree);
}

export function descendantsOf(
  id: string,
  tree: readonly DepartmentNode[],
): string[] {
  const children = new Map<string, string[]>();
  for (const node of tree) {
    if (node.parentId) {
      const siblings = children.get(node.parentId);
      if (siblings) siblings.push(node.id);
      else children.set(node.parentId, [node.id]);
    }
  }
  const included = new Set([id]);
  for (const parent of included)
    for (const child of children.get(parent) ?? []) included.add(child);
  return [...included];
}

// null leaves other roles unchanged; an unlinked leader gets no departments.
export async function leaderDepartmentIds(
  user: ScopeUser | undefined,
  db: Pick<PrismaClient, 'department'>,
): Promise<readonly string[] | null> {
  if (!user || !['MANAGER', 'BRANCH_DIRECTOR'].includes(user.role)) return null;
  const scope = dataScopeForUser(user);
  if (scope.kind === 'organization')
    return (
      await db.department.findMany({
        where: { organizationId: scope.organizationId },
        select: { id: true },
      })
    ).map(({ id }) => id);
  if (scope.kind !== 'department') return [];
  const tree = await db.department.findMany({
    select: { id: true, parentId: true },
  });
  return departmentIdsForScope(scope, tree) || [];
}
