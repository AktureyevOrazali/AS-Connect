import { portalDateTime } from './portal-time';
describe('Portal clock conversion', () => {
  it('keeps local 09:00 while storing the correct UTC instant', () =>
    expect(portalDateTime('2026-10-06', '09:00').toISOString()).toBe(
      '2026-10-06T04:00:00.000Z',
    ));
  it('uses historical timezone rules instead of the present offset', () =>
    expect(portalDateTime('2017-10-06', '09:00').toISOString()).toBe(
      '2017-10-06T03:00:00.000Z',
    ));
});
