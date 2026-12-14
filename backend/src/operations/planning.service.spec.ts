/* Jest fixtures intentionally use untyped mock values. */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { PlanningService } from './planning.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../documents/documents.service';
import { SignatureVerifierService } from '../documents/signature-verifier.service';
import { OperationsService } from './operations.service';
import { RequestUser } from '../auth/interfaces/request-user.interface';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { analyzeAttendance } from '../timesheet/attendance.util';
import { attendanceCredit } from '../timesheet/timesheet-credit.util';
jest.mock('node:fs/promises', () => ({ readFile: jest.fn() }));
describe('Schedules and receipt review', () => {
  const employee: RequestUser = {
      userId: 'employee',
      email: 'e@test',
      role: 'NONE',
      personId: 'person',
      departmentId: 'dept',
    },
    accountant: RequestUser = {
      ...employee,
      userId: 'accountant',
      role: 'ACCOUNTING',
    };
  const bytes = Buffer.from('%PDF-1.7 receipt');
  const file = {
    originalName: 'receipt.pdf',
    fileName: 'receipt.pdf',
    path: '/uploads/receipt.pdf',
  };
  const stored = {
    ...file,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    size: bytes.length,
  };
  const expense = {
    id: 'expense',
    documentId: 'doc',
    amount: 30,
    date: new Date('2026-09-01'),
    note: 'Travel receipt',
    category: 'TRANSPORT',
    files: [stored],
    state: 'pending',
    claimantId: 'employee',
    requestId: 'request',
  };
  const doc = {
    id: 'doc',
    personId: 'person',
    authorId: 'employee',
    type: 'ADVANCE',
    status: 'Подписан',
    departmentId: 'dept',
    signing: { verifiedAt: new Date(), hash: 'signed-advance' },
  };
  const claims = {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    entries = { findMany: jest.fn(), create: jest.fn() };
  const tx = {
    $executeRaw: jest.fn(),
    advanceExpense: claims,
    advanceEntry: entries,
    advanceExpenseSignature: { create: jest.fn(), findUnique: jest.fn() },
    document: { findUnique: jest.fn() },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    auditLog: { create: jest.fn() },
    employeeSchedule: { findMany: jest.fn(), upsert: jest.fn() },
    timesheetRecord: { findMany: jest.fn(), update: jest.fn() },
  };
  const db = {
    ...tx,
    $transaction: jest.fn((callback: (value: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const documents = { findOne: jest.fn() },
    operations = { personAccess: jest.fn(), reviewAccess: jest.fn() };
  const verifier = { verify: jest.fn() };
  const service = new PlanningService(
    db as unknown as PrismaService,
    operations as unknown as OperationsService,
    documents as unknown as DocumentsService,
    verifier as unknown as SignatureVerifierService,
  );
  const dto = {
    requestId: 'request',
    amount: 30,
    date: '2026-09-01',
    category: 'TRANSPORT',
    note: 'Travel receipt',
    files: [file],
  };
  beforeEach(() => {
    jest.clearAllMocks();
    (readFile as jest.Mock).mockResolvedValue(bytes);
    documents.findOne.mockResolvedValue(doc);
    db.user.findUnique.mockResolvedValue({
      personId: 'person',
      isActive: true,
      role: 'ACCOUNTING',
      person: { iin: '000000000001' },
    });
    tx.document.findUnique.mockResolvedValue(doc);
    verifier.verify.mockResolvedValue({
      signerName: 'QA Accountant',
      serialNumber: 'QA',
    });
    db.user.findMany.mockResolvedValue([]);
    claims.findMany.mockResolvedValue([]);
    claims.findUnique.mockResolvedValue(expense);
    claims.create.mockResolvedValue(expense);
    claims.update.mockResolvedValue(expense);
    entries.findMany.mockResolvedValue([{ kind: 'ISSUE', amount: 100 }]);
    entries.create.mockResolvedValue({ id: 'entry' });
    operations.personAccess.mockResolvedValue({
      id: 'person',
      name: 'Person',
      departmentId: 'dept',
    });
    tx.employeeSchedule.findMany.mockResolvedValue([]);
    tx.timesheetRecord.findMany.mockResolvedValue([]);
  });
  it('uses an individual partial-day plan for timing and credit', () => {
    const plan = {
      workStart: '10:00',
      workEnd: '15:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
      creditHours: 4,
    };
    const day = analyzeAttendance(
      ['10:00', '12:00', '13:00', '15:00'].map((time) => ({
        time,
        direction: 'unknown',
      })),
      { date: '2026-09-01', directionMode: 'alternating', plan },
    );
    expect(day).toMatchObject({
      lateMin: 0,
      earlyLeaveMin: 0,
      workedMin: 240,
      lunchMin: 60,
    });
    expect(attendanceCredit(day, plan)).toBe(4);
  });
  it('does not credit a current shift before its individual end', () => {
    const plan = {
      workStart: '10:00',
      workEnd: '15:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
      creditHours: 4,
    };
    const day = analyzeAttendance(
      [
        { time: '10:00', direction: 'entry' },
        { time: '12:00', direction: 'exit' },
      ],
      { date: '2026-09-01', now: new Date('2026-09-01T09:00:00Z'), plan },
    );
    expect(day.status).toBe('in_progress');
    expect(attendanceCredit(day, plan)).toBeUndefined();
  });
  it('retains holidays and only recalculates complete automated rows', async () => {
    await service.saveSchedule(
      {
        personId: 'person',
        from: '2027-01-01',
        to: '2027-01-01',
        weekdays: [5],
        workStart: '10:00',
        workEnd: '15:00',
        lunchStart: '12:00',
        lunchEnd: '13:00',
        creditHours: 4,
        workOnHolidays: false,
        reason: 'Partial shift',
      },
      accountant,
    );
    expect(tx.employeeSchedule.upsert.mock.calls[0][0].create).toMatchObject({
      isWorking: false,
      creditHours: 0,
    });
    expect(tx.timesheetRecord.findMany.mock.calls[0][0].where).toMatchObject({
      source: 'hikcentral',
      hours: { not: null },
    });
  });
  it('does not post money when an employee submits a receipt', async () => {
    claims.findUnique.mockResolvedValue(null);
    await service.submitExpense('doc', dto, employee);
    expect(claims.create).toHaveBeenCalled();
    expect(entries.create).not.toHaveBeenCalled();
  });
  it('keeps receipt submission idempotent', async () => {
    expect(await service.submitExpense('doc', dto, employee)).toBe(expense);
    expect(claims.create).not.toHaveBeenCalled();
  });
  it('rejects duplicate receipts within one advance', async () => {
    claims.findUnique.mockResolvedValue(null);
    claims.findMany.mockResolvedValue([expense]);
    await expect(service.submitExpense('doc', dto, employee)).rejects.toThrow(
      'уже приложен',
    );
    expect(claims.create).not.toHaveBeenCalled();
  });
  it('blocks receipts for an unsigned advance', async () => {
    documents.findOne.mockResolvedValue({ ...doc, signing: null });
    await expect(service.submitExpense('doc', dto, employee)).rejects.toThrow(
      'подписанному',
    );
  });
  it('blocks file traversal before reading the filesystem', async () => {
    await expect(
      service.submitExpense(
        'doc',
        { ...dto, files: [{ ...file, fileName: '../receipt.pdf' }] },
        employee,
      ),
    ).rejects.toThrow('загрузки');
    expect(readFile).not.toHaveBeenCalled();
  });
  const reason = 'Checked receipt';
  const prepare = () =>
    service.expenseSigningPayload('expense', { reason }, accountant);
  const sign = async (hash: string) =>
    service.signExpense('expense', { reason, hash, cms: 'CMS' }, accountant);

  it('blocks the unsigned acceptance endpoint', async () => {
    await expect(
      service.decideExpense(
        'expense',
        { state: 'accepted', reason },
        accountant,
      ),
    ).rejects.toThrow('ЭЦП');
    expect(entries.create).not.toHaveBeenCalled();
  });

  it('rejects acceptance if the original receipt changed', async () => {
    const { hash } = await prepare();
    (readFile as jest.Mock).mockResolvedValue(Buffer.from('%PDF-1.7 changed'));
    await expect(sign(hash)).rejects.toThrow('изменился');
    expect(entries.create).not.toHaveBeenCalled();
  });
  it('records the verified expense atomically with the review decision', async () => {
    const { hash, content } = await prepare();
    const json = Buffer.from(content, 'base64').toString('utf8');
    expect(JSON.parse(json)).toMatchObject({
      advanceHash: 'signed-advance',
      amount: '30.00',
      reason,
      receipts: [{ sha256: stored.sha256 }],
    });
    expect(entries.create).not.toHaveBeenCalled();
    await sign(hash);
    expect(verifier.verify).toHaveBeenCalledWith('CMS', json, '000000000001');
    expect(entries.create.mock.calls[0][0].data).toMatchObject({
      kind: 'EXPENSE',
      amount: 30,
      requestId: expense.id,
    });
    expect(claims.update.mock.calls[0][0].data).toMatchObject({
      state: 'accepted',
      entryId: 'entry',
    });
    expect(
      tx.advanceExpenseSignature.create.mock.calls[0][0].data,
    ).toMatchObject({
      expenseId: expense.id,
      hash,
      content: json,
      cms: 'CMS',
      signerName: 'QA Accountant',
    });
  });
  it('keeps the report pending on verifier failure or mismatched content', async () => {
    const { hash } = await prepare();
    await expect(sign('stale')).rejects.toThrow('изменилась');
    expect(verifier.verify).not.toHaveBeenCalled();
    verifier.verify.mockRejectedValueOnce(new Error('Signature rejected'));
    await expect(sign(hash)).rejects.toThrow('Signature rejected');
    expect(entries.create).not.toHaveBeenCalled();
    expect(claims.update).not.toHaveBeenCalled();
  });
  it('does not subtract money for rejected expenses', async () => {
    await service.decideExpense(
      'expense',
      { state: 'rejected', reason: 'Invalid receipt' },
      accountant,
    );
    expect(entries.create).not.toHaveBeenCalled();
  });
  it('blocks double acceptance', async () => {
    const { hash } = await prepare();
    claims.findUnique.mockResolvedValue({ ...expense, state: 'accepted' });
    await expect(sign(hash)).rejects.toThrow('уже рассмотрен');
    expect(entries.create).not.toHaveBeenCalled();
  });
  it('blocks expenses over the actual balance and employee review', async () => {
    entries.findMany.mockResolvedValue([{ kind: 'ISSUE', amount: 20 }]);
    await expect(sign((await prepare()).hash)).rejects.toThrow('остаток');
    await expect(
      service.expenseSigningPayload('expense', { reason }, employee),
    ).rejects.toThrow('бухгалтерия');
    expect(entries.create).not.toHaveBeenCalled();
  });
});
