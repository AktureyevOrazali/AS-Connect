import { canonicalRecords } from './timesheet-record.util';
describe('Canonical employee days', () => {
  const base = {
    personId: 'p',
    date: new Date('2026-08-04'),
    source: 'manual',
  };
  it('counts duplicate days once and keeps the latest manual correction', () => {
    const older = { ...base, updatedAt: new Date('2026-08-06'), hours: 7 };
    const newer = { ...base, updatedAt: new Date('2026-08-07'), hours: 6 };
    expect(canonicalRecords([newer, older])).toEqual([newer]);
  });
  it('retains manual corrections over a newer automated import', () => {
    const manual = { ...base, updatedAt: new Date('2026-08-06') };
    const imported = {
      ...base,
      source: 'hikcentral',
      updatedAt: new Date('2026-08-07'),
    };
    expect(canonicalRecords([manual, imported])).toEqual([manual]);
  });
  it('does not merge different employees or dates', () => {
    expect(
      canonicalRecords([
        base,
        { ...base, personId: 'other' },
        { ...base, date: new Date('2026-08-05') },
      ]),
    ).toHaveLength(3);
  });
});
