import { VacationsService } from './vacations.service';
import { PrismaService } from '../prisma/prisma.service';
import { VacationStatus } from './dto/create-vacation.dto';
describe('Vacation date validation', () => {
  const db = {
    vacation: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    person: { findFirst: jest.fn() },
  };
  const service = new VacationsService(db as unknown as PrismaService);
  const user = {
    userId: 'hr',
    email: 'h@test',
    role: 'HR' as const,
    personId: null,
    departmentId: null,
  };
  beforeEach(() => {
    jest.clearAllMocks();
    db.person.findFirst.mockResolvedValue({ id: 'person' });
    db.vacation.findFirst.mockResolvedValue({
      id: 'vacation',
      personId: 'person',
      departmentId: 'department',
      startDate: new Date('2026-10-05'),
      endDate: new Date('2026-10-10'),
    });
  });
  it.each([
    ['2026-10-11', '2026-10-10'],
    ['2026-02-31', '2026-03-05'],
    ['invalid', '2026-10-10'],
  ])('rejects an invalid range on creation', async (startDate, endDate) => {
    await expect(
      service.create(
        { personId: 'person', departmentId: 'department', startDate, endDate },
        user,
      ),
    ).rejects.toThrow('период');
    expect(db.vacation.create).not.toHaveBeenCalled();
  });
  it('checks partial updates against the other stored boundary', async () => {
    await expect(
      service.update('vacation', { endDate: '2026-10-04' }, user),
    ).rejects.toThrow('период');
    expect(db.vacation.update).not.toHaveBeenCalled();
  });

  it.each([VacationStatus.ACTIVE, VacationStatus.COMPLETED])(
    'rejects manual status %s',
    async (status) => {
      const dates = { startDate: '2026-10-05', endDate: '2026-10-10' };
      await expect(
        service.create(
          { personId: 'person', departmentId: 'department', ...dates, status },
          user,
        ),
      ).rejects.toThrow('приказ');
      await expect(
        service.update('vacation', { status }, user),
      ).rejects.toThrow('приказ');
      expect(db.vacation.create).not.toHaveBeenCalled();
      expect(db.vacation.update).not.toHaveBeenCalled();
    },
  );

  it('does not allow repurposing a confirmed legacy vacation', async () => {
    db.vacation.findFirst.mockResolvedValue({ status: VacationStatus.ACTIVE });
    await expect(
      service.update('vacation', { endDate: '2026-10-11' }, user),
    ).rejects.toThrow('приказ');
    await expect(service.remove('vacation', user)).rejects.toThrow(
      'нельзя удалить',
    );
  });
});
