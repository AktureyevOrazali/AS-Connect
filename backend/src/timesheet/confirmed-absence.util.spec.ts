import { confirmedAbsences } from './confirmed-absence.util';
/* eslint-disable @typescript-eslint/no-unsafe-assignment -- Jest asymmetric matchers are typed as any. */
import { PrismaService } from '../prisma/prisma.service';
describe('Confirmed attendance exceptions', () => {
  it('includes both calendar days even when dates contain a time', async () => {
    const db = {
      vacation: {
        findMany: jest.fn().mockResolvedValue([
          {
            personId: 'p',
            startDate: new Date('2026-09-01T12:00Z'),
            endDate: new Date('2026-09-02T00:00Z'),
          },
        ]),
      },
      document: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const result = await confirmedAbsences(
      db as unknown as PrismaService,
      ['p'],
      new Date('2026-09-01'),
      new Date('2026-10-01'),
    );
    expect([...result.keys()]).toEqual(['p#2026-09-01', 'p#2026-09-02']);
    expect(db.vacation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ['В отпуске', 'Завершен'] },
        }),
      }),
    );
  });
  it('requires final signature verification and does not excuse unrelated statements', async () => {
    const db = {
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            personId: 'p',
            type: 'LEAVE',
            data: { kind: 'другое' },
            startDate: new Date('2026-09-01'),
            endDate: new Date('2026-09-01'),
          },
          {
            personId: 'p',
            type: 'TRIP',
            startDate: new Date('2026-09-02'),
            endDate: new Date('2026-09-02'),
            lines: [],
          },
        ]),
      },
    };
    const result = await confirmedAbsences(
      db as unknown as PrismaService,
      ['p'],
      new Date('2026-09-01'),
      new Date('2026-10-01'),
    );
    expect(result.has('p#2026-09-01')).toBe(false);
    expect(result.get('p#2026-09-02')).toBe('Командировка');
    expect(db.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'Подписан',
          signing: { verifiedAt: { not: null } },
        }),
      }),
    );
  });

  it('includes signed group trips for requested secondary participants only', async () => {
    const db = {
      vacation: { findMany: jest.fn().mockResolvedValue([]) },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            personId: 'primary',
            type: 'TRIP',
            data: {
              employees: [{ personId: 'secondary' }, { personId: 'outside' }],
            },
            lines: [{ lineType: 'PERSON', personId: 'legacy' }],
            startDate: new Date('2026-09-02'),
            endDate: new Date('2026-09-02'),
          },
        ]),
      },
    };
    const result = await confirmedAbsences(
      db as unknown as PrismaService,
      ['secondary', 'legacy'],
      new Date('2026-09-01'),
      new Date('2026-10-01'),
    );
    expect([...result.entries()]).toEqual([
      ['secondary#2026-09-02', 'Командировка'],
      ['legacy#2026-09-02', 'Командировка'],
    ]);
    expect(db.document.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            {
              type: 'TRIP',
              data: {
                path: ['employees'],
                array_contains: [{ personId: 'secondary' }],
              },
            },
            {
              type: 'TRIP',
              lines: {
                some: {
                  lineType: 'PERSON',
                  personId: { in: ['secondary', 'legacy'] },
                },
              },
            },
          ]),
        }),
      }),
    );
  });
});
