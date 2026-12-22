import { birthdayToday, companyDay } from './employee-events';
import { birthDateFromIin } from '../common/employee-birth-date';
import { CommunityService } from './community.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Employee events', () => {
  it('uses the company calendar at midnight, ignoring the runtime timezone', () => {
    const now = new Date('2026-11-25T19:05:00Z');
    expect(companyDay(now)).toBe('2026-11-26');
    expect(birthdayToday('1990-11-26', now)).toBe(true);
    expect(birthdayToday('1990-11-25', now)).toBe(false);
    expect(birthdayToday(null, now)).toBe(false);
    expect(birthdayToday('1990-02-31', now)).toBe(false);
    expect(birthdayToday('26.11.1990', now)).toBe(false);
  });
  it('shows February 29 only on that calendar day', () => {
    expect(birthdayToday('2000-02-29', new Date('2028-02-29T12:00Z'))).toBe(
      true,
    );
    expect(birthdayToday('2000-02-29', new Date('2027-02-28T12:00Z'))).toBe(
      false,
    );
    expect(birthdayToday('2001-02-29', new Date('2028-02-29T12:00Z'))).toBe(
      false,
    );
  });
  it('uses the encoded century and validates the date when falling back to IIN', () => {
    const now = new Date('2026-12-01T12:00Z');
    expect(birthDateFromIin('901201300000')).toBe('1990-12-01');
    expect(birthDateFromIin('001201600000')).toBe('2000-12-01');
    expect(birthDateFromIin('990229300000')).toBeNull();
    expect(birthDateFromIin('901201000000')).toBeNull();
    expect(birthDateFromIin('901201')).toBeNull();
    expect(birthdayToday(null, now, '901201300000')).toBe(true);
    expect(birthdayToday('1990-12-02', now, '901201300000')).toBe(false);
    expect(birthdayToday(null, now, '991201500000')).toBe(false);
  });
  it('acknowledges only the signed-in employee', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const service = new CommunityService({
      person: { updateMany },
    } as unknown as PrismaService);
    await service.acknowledgeWelcome({
      userId: 'user',
      email: 'u@test.local',
      role: 'NONE',
      personId: 'own-person',
      departmentId: null,
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({
        id: 'own-person',
        welcomeSeenAt: null,
      }) as unknown,
      data: { welcomeSeenAt: expect.any(Date) as unknown },
    });
    await expect(
      service.acknowledgeWelcome({
        userId: 'demo',
        email: 'd@test.local',
        role: 'HR',
        personId: null,
        departmentId: null,
      }),
    ).rejects.toThrow();
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('recognizes an Enbek-only birthday and acknowledges the modal for the day', async () => {
    jest.useFakeTimers({ now: new Date('2026-08-20T12:00:00Z') });
    try {
      const person = {
        id: 'employee',
        name: 'Employee',
        user: { id: 'user' },
        birthdaySeenOn: null as string | null,
        iin: null,
        department: { organizationId: 'org', name: 'Department' },
        enbekContracts: [
          { organizationId: 'org', employeeIin: '960820300000' },
        ],
      };
      const service = new CommunityService({
        person: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              person,
              { ...person, id: 'without-account', user: null },
            ]),
          findFirst: jest.fn().mockResolvedValue(person),
          updateMany: jest.fn(
            ({ data }: { data: { birthdaySeenOn: string } }) => {
              person.birthdaySeenOn = data.birthdaySeenOn;
              return Promise.resolve({ count: 1 });
            },
          ),
        },
      } as unknown as PrismaService);
      const birthdays = await service.birthdayRecipients();
      expect(birthdays.people).toEqual([
        { personId: person.id, userId: 'user', name: person.name },
      ]);
      const user = {
        userId: 'user',
        email: 'u@test.local',
        role: 'NONE' as const,
        personId: person.id,
        departmentId: null,
      };
      await expect(service.employeeEvents(user)).resolves.toMatchObject({
        birthday: '2026-08-20',
      });
      await service.acknowledgeBirthday('2026-08-19', user);
      expect(person.birthdaySeenOn).toBeNull();
      await service.acknowledgeBirthday('2026-08-20', user);
      await expect(service.employeeEvents(user)).resolves.toMatchObject({
        birthday: null,
      });
    } finally {
      jest.useRealTimers();
    }
  });
});
