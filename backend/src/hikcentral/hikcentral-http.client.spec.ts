import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import {
  HikcentralHttpClient,
  HikcentralHttpConfig,
} from './hikcentral-http.client';

describe('HikCentral HTTP transport', () => {
  let server: Server;
  let config: HikcentralHttpConfig;
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/failure') {
        res.writeHead(503).end('unavailable');
        return;
      }
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          url: req.url,
          authorization: req.headers.authorization,
        }),
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address() as AddressInfo;
    config = {
      baseUrl: `http://127.0.0.1:${address.port}`,
      apiPath: '',
      authType: 'basic',
      username: 'test',
      password: 'secret',
      apiKey: '',
      apiKeyHeader: 'X-API-Key',
      rejectUnauthorized: true,
    };
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });
  it('encodes request parameters and passes authentication', async () => {
    const result = await new HikcentralHttpClient().request(config, '/events', {
      filter: 'a b&c',
    });
    expect(result).toEqual({
      url: '/events?filter=a+b%26c',
      authorization: 'Basic ' + Buffer.from('test:secret').toString('base64'),
    });
  });
  it('rejects HTTP failures instead of treating them as empty data', async () => {
    await expect(
      new HikcentralHttpClient().request(config, '/failure'),
    ).rejects.toThrow('HTTP 503');
  });
});
