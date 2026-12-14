import { OperationsService } from './operations.service';
import { advanceTotals, attendanceFingerprint } from './operations.util';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { TimesheetService } from '../timesheet/timesheet.service';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Operations safeguards', () => {
  const user: RequestUser = {
    userId: 'accountant',
    email: 'qa@local',
    role: 'ACCOUNTING',
  };
  const dto = {
    kind: 'RETURN',
    amount: 10,
    date: '2026-09-01',
    note: 'Receipt checked',
    requestId: 'request',
  };
  const doc = {
    id: 'advance',
    type: 'ADVANCE',
    status: 'Подписан',
    amount: 100,
    signing: { verifiedAt: new Date() },
    attachments: [],
  };
  const create = jest.fn();
  const entries = { findUnique: jest.fn(), findMany: jest.fn(), create };
  const tx = {
    $executeRaw: jest.fn(),
    advanceEntry: entries,
    auditLog: { create: jest.fn() },
  };
  const db = {
    $transaction: jest.fn((callback: (value: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const documents = { findOne: jest.fn() };
  const service = new OperationsService(
    db as unknown as PrismaService,
    documents as unknown as DocumentsService,
    {} as TimesheetService,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    documents.findOne.mockResolvedValue(doc);
    entries.findUnique.mockResolvedValue(null);
    entries.findMany.mockResolvedValue([{ kind: 'ISSUE', amount: 20 }]);
    create.mockResolvedValue({ id: 'entry' });
  });
  it('calculates outstanding money from actual entries using cents', () => {
    expect(
      advanceTotals([
        { kind: 'ISSUE', amount: '0.30' },
        { kind: 'EXPENSE', amount: '0.10' },
        { kind: 'RETURN', amount: '0.20' },
      ]),
    ).toEqual({ issued: 0.3, expenses: 0.1, returned: 0.2, balance: 0 });
  });
  it('does not register payments for a merely approved draft', async () => {
    documents.findOne.mockResolvedValue({ ...doc, signing: null });
    await expect(service.addAdvanceEntry(doc.id, dto, user)).rejects.toThrow(
      'ЭЦП',
    );
    expect(create).not.toHaveBeenCalled();
  });
  it('requires receipt review instead of direct expense posting', async () => {
    await expect(
      service.addAdvanceEntry(doc.id, { ...dto, kind: 'EXPENSE' }, user),
    ).rejects.toThrow('Ручное списание');
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects a return above the actual remaining balance', async () => {
    await expect(
      service.addAdvanceEntry(doc.id, { ...dto, amount: 21 }, user),
    ).rejects.toThrow('остаток');
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects issue above the approved amount', async () => {
    await expect(
      service.addAdvanceEntry(
        doc.id,
        { ...dto, kind: 'ISSUE', amount: 81 },
        user,
      ),
    ).rejects.toThrow('сумму');
  });
  it('keeps retries idempotent and checks attachment identity', async () => {
    const previous = {
      ...dto,
      documentId: doc.id,
      createdBy: user.userId,
      date: new Date(dto.date),
      attachmentId: null,
    };
    entries.findUnique.mockResolvedValue(previous);
    expect(await service.addAdvanceEntry(doc.id, dto, user)).toBe(previous);
    expect(create).not.toHaveBeenCalled();
    entries.findUnique.mockResolvedValue({
      ...previous,
      attachmentId: 'changed',
    });
    await expect(service.addAdvanceEntry(doc.id, dto, user)).rejects.toThrow(
      'использован',
    );
  });
  it('does not grant financial posting rights to HR', async () => {
    await expect(
      service.addAdvanceEntry(doc.id, dto, { ...user, role: 'HR' }),
    ).rejects.toThrow('бухгалтерия');
    expect(documents.findOne).not.toHaveBeenCalled();
  });
  it('invalidates a reviewed day when events or hours change', () => {
    const day = { personId: 'person', date: dto.date, events: ['09:00'] };
    const record = { id: 'record', updatedAt: new Date('2026-09-01') };
    const original = attendanceFingerprint(day, record);
    expect(
      attendanceFingerprint({ ...day, events: ['09:00', '18:00'] }, record),
    ).not.toBe(original);
    expect(
      attendanceFingerprint(day, {
        ...record,
        updatedAt: new Date('2026-09-02'),
      }),
    ).not.toBe(original);
  });
});
