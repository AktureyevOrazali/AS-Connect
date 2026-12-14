/* Jest asymmetric matchers intentionally return untyped matcher values. */

import { submissionIssues } from './submission-validation';

describe('Submission content validation', () => {
  const base = {
    type: 'LETTER',
    subject: 'Заявка',
    comment: 'Содержание',
    lines: [],
    attachments: [],
  };
  it('returns all actionable errors together for incomplete payment requests', () => {
    const issues = submissionIssues({
      ...base,
      subject: '',
      comment: '{{сумма}}',
      amount: -1,
      data: { template: 'payment' },
    });
    expect(issues.map((issue) => issue.field)).toEqual([
      'subject',
      'comment',
      'amount',
      'attachments',
    ]);
  });
  it('requires invoices only for the payment template, not every letter', () => {
    expect(submissionIssues(base)).toEqual([]);
    expect(
      submissionIssues({ ...base, data: { template: 'payment' } }),
    ).toEqual([expect.objectContaining({ code: 'attachment.payment' })]);
  });
  it('rejects invalid money, zero quantities and inconsistent line totals', () => {
    const issues = submissionIssues({
      ...base,
      amount: Number.POSITIVE_INFINITY,
      lines: [
        { name: 'Позиция', quantity: 0, unitPrice: 1.001, totalAmount: 2 },
        { name: 'Позиция', quantity: 2, unitPrice: 10, totalAmount: 25 },
      ],
    });
    expect(issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        'amount.invalid',
        'line.quantity',
        'line.amount',
        'line.total',
      ]),
    );
  });
  it('allows general statements without dates and rejects inverted absence periods', () => {
    expect(
      submissionIssues({ ...base, type: 'LEAVE', data: { kind: 'другое' } }),
    ).toEqual([]);
    expect(
      submissionIssues({
        ...base,
        type: 'LEAVE',
        startDate: new Date('2026-11-10'),
        endDate: new Date('2026-11-09'),
      }),
    ).toEqual([expect.objectContaining({ code: 'date.order' })]);
  });
  it('validates all trip budgets and detects duplicate employees', () => {
    const valid = {
      ...base,
      type: 'TRIP',
      destination: 'Алматы',
      startDate: new Date('2026-11-09'),
      endDate: new Date('2026-11-10'),
      amount: 0.3,
      data: {
        employees: [
          { personId: 'first', daily: 0.1 },
          { personId: 'second', daily: 0.2 },
        ],
      },
    };
    expect(submissionIssues(valid)).toEqual([]);
    expect(submissionIssues({ ...valid, amount: 1 })).toEqual([
      expect.objectContaining({ code: 'trip.total' }),
    ]);
    expect(
      submissionIssues({
        ...valid,
        data: {
          employees: [{ personId: 'first' }, { personId: 'first', daily: -1 }],
        },
      }).map((issue) => issue.code),
    ).toEqual(expect.arrayContaining(['trip.people', 'trip.cost']));
  });
  it('rejects unsafe and duplicate attachments before file access', () => {
    const file = {
      fileName: '../secret',
      path: '/uploads/../secret',
      originalName: 'secret',
    };
    expect(
      submissionIssues({ ...base, attachments: [file, file] }).map(
        (issue) => issue.code,
      ),
    ).toEqual(['attachment.path', 'attachment.path', 'attachment.duplicate']);
  });
});
