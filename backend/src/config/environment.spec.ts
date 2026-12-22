import { jwtDurationSeconds, validateEnvironment } from './environment';

const base = {
  DATABASE_URL: 'postgresql://user:password@localhost/db',
  JWT_SECRET: 'test-secret',
};
describe('Environment validation', () => {
  it('provides typed local defaults', () => {
    expect(validateEnvironment(base)).toMatchObject({
      PORT: 3001,
      HOST: '0.0.0.0',
      JWT_EXPIRES_IN: '7d',
    });
  });
  it.each(['0', '65536', 'abc'])('rejects invalid port %s', (PORT) => {
    expect(() => validateEnvironment({ ...base, PORT })).toThrow('PORT');
  });
  it('rejects a missing secret', () => {
    expect(() =>
      validateEnvironment({ DATABASE_URL: base.DATABASE_URL }),
    ).toThrow('JWT_SECRET');
  });
  it('rejects a production authentication bypass', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        NODE_ENV: 'production',
        DEV_FREE_LOGIN: 'true',
      }),
    ).toThrow('forbidden');
  });
  it('uses the configured JWT lifetime', () => {
    expect(jwtDurationSeconds('2h')).toBe(7200);
    expect(jwtDurationSeconds('7d')).toBe(604800);
  });
  it('requires a dedicated local database and uploads for a training API', () => {
    const training = {
      ...base,
      AZIA_TRAINING_STAND: 'true',
      AZIA_UPLOADS_ROOT: 'work/training/uploads',
      NODE_ENV: 'development',
      HOST: '127.0.0.1',
      DATABASE_URL: 'postgresql://user:password@127.0.0.1:55439/azia_training',
    };
    expect(validateEnvironment(training)).toMatchObject({ HOST: '127.0.0.1' });
    expect(() =>
      validateEnvironment({ ...training, DATABASE_URL: base.DATABASE_URL }),
    ).toThrow('Training requires');
    expect(() => validateEnvironment({ ...training, HOST: '0.0.0.0' })).toThrow(
      'Training requires',
    );
  });
});
