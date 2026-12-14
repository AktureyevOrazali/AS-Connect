import { Prisma } from '@prisma/client';

export const enbekIdentitySelect = {
  select: { organizationId: true, employeeIin: true },
} satisfies Prisma.EnbekContractFindManyArgs;

type EmployeeIdentity = {
  iin?: string | null;
  department?: { organizationId?: string | null } | null;
  enbekContracts?: { organizationId: string; employeeIin: string }[];
};

export function employeeIin(person: EmployeeIdentity) {
  const stored = person.iin?.trim();
  if (stored) return stored;
  const organizationId = person.department?.organizationId;
  if (!organizationId) return null;
  const identifiers = new Set(
    person.enbekContracts
      ?.filter((contract) => contract.organizationId === organizationId)
      .map((contract) => contract.employeeIin),
  );
  return identifiers.size === 1 ? [...identifiers][0] : null;
}

export function withEmployeeIin<T extends EmployeeIdentity>(person: T) {
  const { enbekContracts, ...fields } = person;
  return { ...fields, iin: employeeIin({ ...fields, enbekContracts }) };
}

export function directoryIdentity(person: EmployeeIdentity & { id: string }) {
  const iin = employeeIin(person);
  return iin && /^\d{12}$/.test(iin) ? `iin:${iin}` : `person:${person.id}`;
}

export const directoryPersonSelect = {
  id: true,
  name: true,
  iin: true,
  createdAt: true,
  department: { select: { organizationId: true } },
  user: { select: { id: true } },
  enbekContracts: enbekIdentitySelect,
} satisfies Prisma.PersonSelect;

type DirectoryPerson = Prisma.PersonGetPayload<{
  select: typeof directoryPersonSelect;
}>;

export function compareDirectoryPeople(a: DirectoryPerson, b: DirectoryPerson) {
  return (
    Number(Boolean(b.user)) - Number(Boolean(a.user)) ||
    Number(Boolean(b.iin?.trim())) - Number(Boolean(a.iin?.trim())) ||
    a.createdAt.getTime() - b.createdAt.getTime() ||
    a.id.localeCompare(b.id)
  );
}

export function fullDirectoryName(people: readonly { name: string }[]) {
  function parts(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .filter((part) => part.length > 2).length;
  }
  return people.reduce(
    (best, person) => (parts(person.name) > parts(best) ? person.name : best),
    people[0].name,
  );
}
