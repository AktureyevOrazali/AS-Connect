import { createContext, Fragment, lazy, Suspense, useContext, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { peopleApi } from '../api/people';
import { departmentsApi } from '../api/departments';
import { useAuthStore } from '../store/auth';
import { DialogShell } from './DialogShell';
import { LoadingSkeleton } from './LoadingSkeleton';
import type { Department, Person } from '../types';
import { groupByOrganization, type OrganizationIdentity } from '../utils/employeeGroups';
import '../styles/employees.css';

const EmployeeCard = lazy(() => import('./EmployeeCard').then(module => ({ default: module.EmployeeCard })));

type EmployeeReference = { id?: string; personId?: string | null; person?: Pick<Person, 'id' | 'department' | 'departmentId'>; departmentId?: string; department?: Department | string; organization?: OrganizationIdentity | null };
type CardRequest = { id: string; month?: string; organizationId?: string };
const EmployeeContext = createContext<{
  open: (request: CardRequest) => void;
  name: (id: string) => string | undefined;
  organization: (item: EmployeeReference) => OrganizationIdentity | undefined;
}>({ open: () => {}, name: () => undefined, organization: item => item.organization || (typeof item.department === 'object' ? item.department?.organization : undefined) || item.person?.department?.organization });

export function EmployeeDirectoryProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore(state => state.user);
  const [selected, setSelected] = useState<CardRequest | null>(null);
  const directory = useQuery({ queryKey: ['employee-directory', user?.id], queryFn: async () => {
    const [people, departments] = await Promise.all([peopleApi.getAll(), departmentsApi.getAll()]);
    return { people, departments };
  }, enabled: Boolean(user), staleTime: 60000 });
  const value = useMemo(() => {
    const people = new Map(directory.data?.people.map(person => [person.id, person]));
    const departments = new Map(directory.data?.departments.map(department => [department.id, department]));
    return { open: setSelected, name: (id: string) => people.get(id)?.name, organization: (item: EmployeeReference) => {
      if (item.organization) return item.organization;
      const knownPerson = people.get(item.personId || item.person?.id || item.id || '');
      const person = item.person || knownPerson;
      const itemDepartment = typeof item.department === 'object' ? item.department : undefined;
      const department = item.person?.department || (!item.personId ? itemDepartment : undefined) || knownPerson?.department || itemDepartment || departments.get(person?.departmentId || item.departmentId || '');
      return department?.organization || departments.get(department?.id || '')?.organization;
    } };
  }, [directory.data]);
  const closeCard = () => setSelected(null);
  return <EmployeeContext.Provider value={value}>{children}{selected && <Suspense fallback={
    <DialogShell isOpen onClose={closeCard} title="Карточка сотрудника" className="employee-card">
      <div className="modal-body"><LoadingSkeleton rows={4} label="Загрузка карточки" /></div>
    </DialogShell>
  }><EmployeeCard key={selected.id} personId={selected.id} initialMonth={selected.month} organizationId={selected.organizationId} onClose={closeCard} /></Suspense>}</EmployeeContext.Provider>;
}

export function EmployeeName({ personId, name, month, organizationId, interactive = true }: { personId?: string; name?: string; month?: string; organizationId?: string; interactive?: boolean }) {
  const { open, name: findName } = useContext(EmployeeContext);
  name = name || (personId ? findName(personId) : undefined);
  if (!personId || !interactive) return <span>{name || '—'}</span>;
  return <button type="button" className="employee-name" aria-label={`Карточка сотрудника: ${name || personId}`} onClick={event => { event.preventDefault(); event.stopPropagation(); open({ id: personId, month, organizationId }); }}>{name || 'Сотрудник'}</button>;
}

export function EmployeeTableRows<T extends EmployeeReference>({ items, columns, grouped = true, children }: { items: T[]; columns: number; grouped?: boolean; children: (item: T) => ReactNode }) {
  const { organization } = useContext(EmployeeContext);
  if (!grouped) return <>{items.map(children)}</>;
  return <>{groupByOrganization(items, organization).map(group => <Fragment key={group.id}>
    <tr className="employee-organization-row"><th colSpan={columns} scope="rowgroup"><span>{group.name}</span><small>{group.items.length} записей</small></th></tr>
    {group.items.map(children)}
  </Fragment>)}</>;
}

export function EmployeeGroups<T extends EmployeeReference>({ items, children }: { items: T[]; children: (item: T) => ReactNode }) {
  const { organization } = useContext(EmployeeContext);
  return <>{groupByOrganization(items, organization).map(group => <section className="employee-organization-group" key={group.id}>
    <h4>{group.name}<small>{group.items.length}</small></h4>{group.items.map(children)}
  </section>)}</>;
}

export function EmployeeOptions({ people }: { people: Person[] }) {
  const { organization } = useContext(EmployeeContext);
  return <>{groupByOrganization(people, person => organization({ ...person, person })).map(group => <optgroup key={group.id} label={group.name}>
    {[...group.items].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
  </optgroup>)}</>;
}
