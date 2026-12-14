import { IntegrationsService } from './integrations.service';
import {
  BumblebeeAuthenticationError,
  BumblebeeLoginClient,
} from './bumblebee-login.client';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '@prisma/client';

function fixture(blocked = false) {
  const config = {
    syncMode: 'bumblebee' as const,
    baseUrl: 'https://skud.test',
    username: 'test',
    password: 'test-password',
    ...(blocked
      ? {
          authenticationFailure: {
            code: 210,
            message: 'Вход отклонён; осталось 2 попытки',
            checkedAt: '2026-10-20T00:00:00Z',
          },
        }
      : {}),
  };
  const row = {
    id: 'integration',
    enabled: true,
    mockMode: false,
    type: 'HIKCENTRAL',
    config,
    updatedAt: new Date(),
  };
  const prisma = {
    integrationSettings: {
      findUnique: jest.fn().mockResolvedValue(row),
      upsert: jest
        .fn<Promise<typeof row>, [Prisma.IntegrationSettingsUpsertArgs]>()
        .mockResolvedValue(row),
      updateMany: jest
        .fn<
          Promise<{ count: number }>,
          [Prisma.IntegrationSettingsUpdateManyArgs]
        >()
        .mockResolvedValue({ count: 1 }),
    },
  };
  const browser = { close: jest.fn().mockResolvedValue(undefined) };
  const client = {
    login: jest
      .fn()
      .mockResolvedValue({ browser, sid: 'test-session', page: {} }),
  };
  const service = new IntegrationsService(
    prisma as unknown as PrismaService,
    client as unknown as BumblebeeLoginClient,
  );
  return { service, prisma, client, browser, config, row };
}

describe('HikCentral connection verification', () => {
  it('actually logs in and closes the verification session', async () => {
    const { service, client, browser } = fixture();
    expect(await service.testConnection('HIKCENTRAL')).toMatchObject({
      reachable: true,
    });
    expect(client.login).toHaveBeenCalledTimes(1);
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it('reports and persists a server rejection, without claiming a working connection', async () => {
    const { service, client, prisma } = fixture();
    client.login.mockRejectedValue(new BumblebeeAuthenticationError(210, 2));
    const result = await service.testConnection('HIKCENTRAL');
    expect(result.reachable).toBe(false);
    expect(result.message).toContain('Осталось попыток: 2');
    const update = prisma.integrationSettings.updateMany.mock.calls[0][0];
    expect(update.data.config).toHaveProperty(
      'authenticationFailure.code',
      210,
    );
  });

  it('does not spend another login attempt when authentication is blocked', async () => {
    const { service, client, config } = fixture(true);
    await expect(service.openHikCentralSession(config)).rejects.toThrow(
      'осталось 2 попытки',
    );
    expect(await service.testConnection('HIKCENTRAL')).toMatchObject({
      reachable: false,
    });
    expect(client.login).not.toHaveBeenCalled();
  });

  it('does not persist a credential block for transport failures', async () => {
    const { service, client, prisma } = fixture();
    client.login.mockRejectedValue(new Error('Connection timed out'));
    expect(await service.testConnection('HIKCENTRAL')).toMatchObject({
      reachable: false,
    });
    expect(prisma.integrationSettings.updateMany).not.toHaveBeenCalled();
  });

  it('preserves the block when unrelated integration settings are saved', async () => {
    const { service, prisma, config } = fixture(true);
    await service.upsert('HIKCENTRAL', {
      enabled: true,
      mockMode: false,
      config: {
        ...config,
        autoSyncIntervalMin: 30,
        authenticationFailure: undefined,
      },
    });
    const update = prisma.integrationSettings.upsert.mock.calls[0][0];
    expect(update.update.config).toHaveProperty(
      'authenticationFailure',
      config.authenticationFailure,
    );
  });

  it('clears the block after credentials change and verifies the new credentials', async () => {
    const { service, prisma, client, config } = fixture(true);
    const changed = { ...config, password: 'new-password' };
    await service.upsert('HIKCENTRAL', {
      enabled: true,
      mockMode: false,
      config: changed,
    });
    const update = prisma.integrationSettings.upsert.mock.calls[0][0] as {
      update: { config: Record<string, unknown> };
    };
    expect(update.update.config).not.toHaveProperty('authenticationFailure');
    expect(
      await service.testConnection('HIKCENTRAL', { config: changed }),
    ).toMatchObject({ reachable: true });
    expect(client.login).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'new-password' }),
    );
  });
});
