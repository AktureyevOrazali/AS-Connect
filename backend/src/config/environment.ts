export function validateEnvironment(env: Record<string, unknown>) {
  const config = { ...env };
  for (const key of ['DATABASE_URL', 'JWT_SECRET']) {
    if (typeof config[key] !== 'string' || !config[key].trim()) {
      throw new Error(`${key} must be configured in backend/.env`);
    }
  }
  const database = new URL(config.DATABASE_URL as string);
  if (!['postgres:', 'postgresql:'].includes(database.protocol)) {
    throw new Error('DATABASE_URL must point to PostgreSQL');
  }
  const port = Number(config.PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  config.PORT = port;
  config.HOST ??= '0.0.0.0';
  config.CORS_ORIGINS ??= 'http://localhost:5174,http://127.0.0.1:5174';
  if (
    config.AZIA_TRAINING_STAND === 'true' &&
    (config.NODE_ENV !== 'development' ||
      config.HOST !== '127.0.0.1' ||
      database.hostname !== '127.0.0.1' ||
      database.port !== '55439' ||
      database.pathname !== '/azia_training' ||
      !config.AZIA_UPLOADS_ROOT)
  ) {
    throw new Error(
      'Training requires a loopback API, dedicated PostgreSQL and uploads.',
    );
  }
  const expiresIn = config.JWT_EXPIRES_IN ?? '7d';
  if (typeof expiresIn !== 'string' || !/^[1-9]\d*(s|m|h|d)$/.test(expiresIn)) {
    throw new Error('JWT_EXPIRES_IN must be a duration such as 1h or 7d');
  }
  config.JWT_EXPIRES_IN = expiresIn;
  if (config.NCANODE_URL) {
    if (typeof config.NCANODE_URL !== 'string')
      throw new Error('NCANODE_URL must be a string');
    const endpoint = new URL(config.NCANODE_URL);
    if (
      !['http:', 'https:'].includes(endpoint.protocol) ||
      endpoint.username ||
      endpoint.password ||
      endpoint.search ||
      endpoint.hash
    ) {
      throw new Error('NCANODE_URL must be an HTTP(S) service URL');
    }
  }
  if (
    config.DEV_FREE_LOGIN !== undefined &&
    config.DEV_FREE_LOGIN !== 'true' &&
    config.DEV_FREE_LOGIN !== 'false'
  ) {
    throw new Error('DEV_FREE_LOGIN must be true or false');
  }
  if (config.NODE_ENV === 'production' && config.DEV_FREE_LOGIN === 'true') {
    throw new Error('DEV_FREE_LOGIN is forbidden in production');
  }
  return config;
}

export function jwtDurationSeconds(duration: string): number {
  const units = { s: 1, m: 60, h: 3600, d: 86400 };
  return (
    Number(duration.slice(0, -1)) *
    units[duration.slice(-1) as keyof typeof units]
  );
}
