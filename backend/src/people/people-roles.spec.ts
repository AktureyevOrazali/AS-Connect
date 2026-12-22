import { PeopleService } from './people.service';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';
const director: RequestUser = {
  userId: 'director',
  role: 'DIRECTOR',
  email: 'test@local',
  personId: null,
  departmentId: null,
};
const person = { id: 'p', name: 'Любой сотрудник', departmentId: 'd' };
const tx = {
  $executeRaw: jest.fn(),
  person: { update: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
  },
  auditLog: { create: jest.fn() },
};
const db = {
  ...tx,
  $transaction: jest.fn((cb: (client: typeof tx) => unknown) => cb(tx)),
};
const service = new PeopleService(db as unknown as PrismaService);

it('restricts direct employee creation and transfers to the editor department', async () => {
  const deputy = {
    userId: 'deputy',
    email: 'deputy@example.test',
    role: 'DEPUTY' as const,
    personId: 'deputy-person',
    departmentId: 'own',
  };
  await expect(
    service.create({ name: 'Employee', departmentId: 'foreign' }, deputy),
  ).rejects.toThrow('своё подразделение');
  await expect(
    service.update('p', { departmentId: 'foreign' }, deputy),
  ).rejects.toThrow('своё подразделение');
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(service, 'findOne').mockResolvedValue(person as never);
  tx.person.update.mockResolvedValue(person);
  tx.person.create.mockResolvedValue(person);
  tx.person.findUnique.mockResolvedValue(person);
  tx.user.findUnique.mockResolvedValue({
    id: 'account',
    role: 'NONE',
    personId: 'p',
    isActive: true,
  });
  tx.user.update.mockResolvedValue({ id: 'account' });
  tx.user.create.mockResolvedValue({ id: 'created' });
});
it('changes role through editing a person and retains the same account identity', async () => {
  await service.update('p', { name: person.name, role: 'MANAGER' }, director);
  expect(tx.person.update).toHaveBeenCalledWith({
    where: { id: 'p' },
    data: { name: person.name },
  });
  expect(tx.user.update).toHaveBeenCalledWith({
    where: { id: 'account' },
    data: { role: 'MANAGER', managedOrganizationId: null },
  });
  expect(tx.user.create).not.toHaveBeenCalled();
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
});
it('automatically creates a personal login for an employee without an account', async () => {
  tx.user.findUnique.mockResolvedValue(null);
  const saved = await service.update('p', { role: 'HR' }, director);
  expect(saved.accountAccess?.login).toBe('as-p');
  expect(saved.accountAccess?.temporaryPassword.length).toBeGreaterThan(12);
  expect(tx.user.create).toHaveBeenCalledTimes(1);
});
it('denies role changes by HR before any mutation', async () => {
  await expect(
    service.update('p', { role: 'DIRECTOR' }, { ...director, role: 'HR' }),
  ).rejects.toThrow('генеральный директор');
  expect(tx.person.update).not.toHaveBeenCalled();
});
it('protects the director own role', async () => {
  tx.user.findUnique.mockResolvedValue({
    id: director.userId,
    role: 'DIRECTOR',
    personId: 'p',
    isActive: true,
  });
  await expect(service.update('p', { role: 'NONE' }, director)).rejects.toThrow(
    'собственную роль',
  );
  expect(tx.user.update).not.toHaveBeenCalled();
});
