export interface OrganizationIdentity { id: string; name: string }

/** Organization IDs keep equally named organizations separate. Unassigned people stay last. */
export function groupByOrganization<T>(items: T[], resolve: (item: T) => OrganizationIdentity | undefined) {
  const groups = new Map<string, { id: string; name: string; items: T[] }>();
  for (const item of items) {
    const organization = resolve(item);
    const id = organization?.id || '__unassigned';
    let group = groups.get(id);
    if (!group) {
      group = { id, name: organization?.name || 'Без организации', items: [] };
      groups.set(id, group);
    }
    group.items.push(item);
  }
  return [...groups.values()].sort((a, b) => a.id === '__unassigned' ? 1 : b.id === '__unassigned' ? -1 : a.name.localeCompare(b.name, 'ru') || a.id.localeCompare(b.id));
}
