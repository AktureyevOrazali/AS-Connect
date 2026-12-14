import {
  approvalAccess,
  activeDelegationWhere,
  type ActiveDelegation,
} from './approval-access';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

describe('Approval delegation permissions', () => {
  const user: RequestUser = {
    userId: 'deputy',
    role: 'HR',
    personId: 'deputy-person',
    departmentId: null,
    email: 'test@local',
  };
  const document = {
    authorId: 'author',
    personId: 'employee',
    status: 'На подпись',
    approverId: 'principal',
    approvalSteps: [
      { userId: 'principal', state: 'pending' },
      { userId: 'second', state: 'pending' },
    ],
  };
  const grant = {
    id: 'grant',
    principalId: 'principal',
    deputyId: user.userId,
    principal: { name: 'Основной' },
  } as ActiveDelegation;
  it('allows only an active deputy or the original approver', () => {
    expect(approvalAccess(document, user, [grant])).toEqual({
      canAct: true,
      delegationId: 'grant',
      actingFor: { id: 'principal', name: 'Основной' },
    });
    expect(approvalAccess(document, user, [])).toEqual({ canAct: false });
    expect(
      approvalAccess(document, { ...user, userId: 'principal' }, []),
    ).toEqual({ canAct: true });
  });
  it('denies authors, beneficiaries, other route participants and repeated actual signers', () => {
    for (const extra of [
      { data: { employees: [{ personId: user.personId! }] } },
      { lines: [{ personId: user.personId! }] },
    ]) {
      expect(
        approvalAccess({ ...document, type: 'TRIP', ...extra }, user, [grant])
          .canAct,
      ).toBe(false);
    }
    expect(
      approvalAccess({ ...document, authorId: user.userId }, user, [grant])
        .canAct,
    ).toBe(false);
    expect(
      approvalAccess({ ...document, personId: user.personId! }, user, [grant])
        .canAct,
    ).toBe(false);
    expect(
      approvalAccess(
        {
          ...document,
          approvalSteps: [
            ...document.approvalSteps,
            { userId: user.userId, state: 'pending' },
          ],
        },
        user,
        [grant],
      ).canAct,
    ).toBe(false);
    expect(
      approvalAccess(
        {
          ...document,
          approvalSteps: [
            { userId: 'previous', state: 'signed', actedById: user.userId },
          ],
        },
        user,
        [grant],
      ).canAct,
    ).toBe(false);
    expect(
      approvalAccess(document, { ...user, role: 'NONE' }, [grant]).canAct,
    ).toBe(false);
    expect(
      approvalAccess({ ...document, status: 'Подписан' }, user, [grant]).canAct,
    ).toBe(false);
  });
  it('uses inclusive calendar dates in Qyzylorda and excludes revoked/inactive participants', () => {
    expect(
      activeDelegationWhere(new Date('2026-11-09T19:00:00Z')),
    ).toMatchObject({
      revokedAt: null,
      startDate: { lte: new Date('2026-11-10') },
      endDate: { gte: new Date('2026-11-10') },
      principal: { isActive: true },
      deputy: { isActive: true },
    });
  });
});
