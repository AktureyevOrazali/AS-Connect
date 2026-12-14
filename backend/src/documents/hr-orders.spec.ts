import { submissionIssues } from './submission-validation';

describe('Personnel order validation', () => {
  const base = {
    type: 'HR_CHANGE',
    subject: 'Приказ',
    comment: 'Текст приказа',
    startDate: new Date('2026-11-17'),
    lines: [],
    attachments: [],
  };
  it('accepts a complete hire order', () => {
    expect(
      submissionIssues({
        ...base,
        data: {
          hrKind: 'HIRE',
          reason: 'Договор',
          position: 'Инженер',
          schedule: '5/2',
          probation: 'Без испытания',
          newSalary: 250000,
        },
      }),
    ).toEqual([]);
  });
  it('rejects incomplete hires and invalid salaries', () => {
    const issues = submissionIssues({
      ...base,
      startDate: undefined,
      data: { hrKind: 'HIRE', newSalary: -1 },
    }).map((issue) => issue.code);
    expect(issues).toEqual(
      expect.arrayContaining([
        'hr.date',
        'hr.reason',
        'hr.position',
        'hr.schedule',
        'hr.probation',
        'hr.salary',
      ]),
    );
  });
  it('requires a vacation end date and a transfer target', () => {
    expect(
      submissionIssues({
        ...base,
        data: { hrKind: 'VACATION', reason: 'Заявление' },
      }),
    ).toEqual([expect.objectContaining({ code: 'hr.endDate' })]);
    expect(
      submissionIssues({
        ...base,
        data: {
          hrKind: 'TRANSFER',
          reason: 'Договор',
          position: 'Инженер',
          schedule: '5/2',
          newSalary: 1,
        },
      }),
    ).toEqual([expect.objectContaining({ code: 'hr.department' })]);
  });
  it('preserves historic salary documents', () => {
    expect(
      submissionIssues({ ...base, data: { oldSalary: 100, newSalary: 200 } }),
    ).toEqual([]);
  });
});
