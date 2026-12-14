import { HikcentralService } from './hikcentral.service';

jest.mock('@nestjs/schedule', () => ({ SchedulerRegistry: class {} }));

function fixture() {
  const state = {
    config: { enabled: true, mockMode: false, syncMode: 'bumblebee' },
    attendanceSyncInProgress: false,
    loadConfig: jest.fn().mockResolvedValue(undefined),
    isClosedDate: jest.fn().mockResolvedValue(false),
    loginToBumblebee: jest.fn(),
    fetchBumblebeeTransactions: jest.fn().mockResolvedValue([]),
    persistTransactionEvents: jest.fn().mockResolvedValue(undefined),
    saveTransactionRecords: jest
      .fn()
      .mockResolvedValue({ created: 0, updated: 0, skipped: 0, total: 0 }),
    logger: { warn: jest.fn(), log: jest.fn() },
  };
  const service = Object.assign(
    Object.create(HikcentralService.prototype),
    state,
  ) as HikcentralService;
  return { service, state };
}

describe('HikCentral attendance synchronization', () => {
  it('rejects overlapping imports and closes the browser after the first import', async () => {
    const { service, state } = fixture();
    const browser = { close: jest.fn().mockResolvedValue(undefined) };
    let finish!: (session: unknown) => void;
    state.loginToBumblebee.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const first = service.syncAttendance('2026-10-01', '2026-10-06', 'merge');
    await Promise.resolve();
    await expect(
      service.syncAttendance('2026-10-01', '2026-10-06', 'merge'),
    ).rejects.toThrow('Синхронизация СКУД уже выполняется');
    finish({ page: {}, browser, sid: 'test' });
    await first;
    expect(state.saveTransactionRecords).toHaveBeenCalledWith([], true);
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it('allows a retry after login fails', async () => {
    const { service, state } = fixture();
    state.loginToBumblebee.mockRejectedValueOnce(new Error('Unavailable'));
    await expect(
      service.syncAttendance('2026-10-01', '2026-10-06', 'merge'),
    ).rejects.toThrow('Unavailable');
    const browser = { close: jest.fn().mockResolvedValue(undefined) };
    state.loginToBumblebee.mockResolvedValue({
      page: {},
      browser,
      sid: 'test',
    });
    await expect(
      service.syncAttendance('2026-10-01', '2026-10-06', 'merge'),
    ).resolves.toMatchObject({ total: 0 });
  });

  it.each(['manual', 'csv'])(
    'preserves %s corrections when merging real attendance',
    async (source) => {
      const { service } = fixture();
      const update = jest.fn();
      Object.assign(service, {
        aggregateTransactionsByDay: () =>
          new Map([
            [
              'employee',
              {
                employeeId: '1',
                fullName: 'Employee',
                dateStr: '2026-10-01',
                events: [],
                arrival: '08:00',
                departure: '17:00',
              },
            ],
          ]),
        resolvePersonByEmployeeIdOrName: jest.fn().mockResolvedValue({
          id: 'person',
          status: 'active',
          departmentId: 'dept',
        }),
        computeAttendanceHours: () => 8,
        prisma: {
          employeeSchedule: { findUnique: jest.fn().mockResolvedValue(null) },
          timesheetRecord: {
            findFirst: jest.fn().mockResolvedValue({
              id: 'record',
              source,
              comment: 'Исправлено кадровиком',
            }),
            update,
          },
        },
      });
      const save =
        HikcentralService.prototype['saveTransactionRecords'].bind(service);
      const result = await save([], true);
      expect(update).not.toHaveBeenCalled();
      expect(result.skipped).toBe(1);
    },
  );
  it('uses the Kazakhstan local day for UTC API events', () => {
    const { service } = fixture();
    expect(
      service['normalizeEvent']({
        eventTime: '2026-10-08T21:30:00Z',
        personName: 'Анна',
      }),
    ).toMatchObject({ date: '2026-10-09', time: '02:30:00' });
  });
  it('coalesces live requests, caches the feed and never writes timesheet records', async () => {
    const { service, state } = fixture();
    const feed = {
      events: [],
      checkedAt: new Date().toISOString(),
      source: 'HikCentral',
      doorStateSupported: false,
    };
    const read = jest.fn().mockResolvedValue(feed);
    Object.assign(service, { readLiveEvents: read });
    const results = await Promise.all([
      service.liveEvents(),
      service.liveEvents(),
    ]);
    expect(results).toEqual([feed, feed]);
    expect(await service.liveEvents()).toEqual(feed);
    expect(read).toHaveBeenCalledTimes(1);
    expect(state.persistTransactionEvents).not.toHaveBeenCalled();
    expect(state.saveTransactionRecords).not.toHaveBeenCalled();
  });
  it('does not label disabled or demo integrations as live', async () => {
    const { service, state } = fixture();
    state.config.mockMode = true;
    await expect(service.liveEvents()).rejects.toThrow('реальной СКУД');
  });
});
