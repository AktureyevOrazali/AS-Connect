import {
  BumblebeeAuthenticationError,
  readBumblebeeLogin,
} from './bumblebee-login.client';

describe('HikCentral login response', () => {
  it.each([
    { SID: 'session' },
    { Login: { SID: 'session' } },
    { ResponseStatus: { ErrorCode: 0, Data: { Login: { SID: 'session' } } } },
  ])('reads structured session responses', (payload) => {
    expect(readBumblebeeLogin(payload)).toBe('session');
  });

  it('reports the real rejection and remaining attempts even for HTTP 200', () => {
    let failure: unknown;
    try {
      readBumblebeeLogin({
        ResponseStatus: {
          ErrorCode: 210,
          Data: { Login: { RemainingLoginNumber: 2 } },
        },
      });
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(BumblebeeAuthenticationError);
    expect(failure).toMatchObject({ serverCode: 210, remainingAttempts: 2 });
    expect((failure as Error).message).toContain('Осталось попыток: 2');
  });

  it('does not accept an empty or missing session as a successful login', () => {
    expect(() => readBumblebeeLogin({ SID: ' ' })).toThrow('не вернул сессию');
    expect(() =>
      readBumblebeeLogin({ ResponseStatus: { ErrorCode: 0 } }),
    ).toThrow('не вернул сессию');
  });
});
