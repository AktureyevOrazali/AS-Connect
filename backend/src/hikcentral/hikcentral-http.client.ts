import { Injectable } from '@nestjs/common';
import * as http from 'http';
import * as https from 'https';

export interface HikcentralHttpConfig {
  baseUrl: string;
  apiPath: string;
  authType: 'basic' | 'apikey' | 'none';
  username: string;
  password: string;
  apiKey: string;
  apiKeyHeader: string;
  rejectUnauthorized: boolean;
}

@Injectable()
export class HikcentralHttpClient {
  request(
    config: HikcentralHttpConfig,
    endpoint: string,
    query: Record<string, string> = {},
  ): Promise<unknown> {
    const url = new URL(config.apiPath + endpoint, config.baseUrl);
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, value);
    if (!['http:', 'https:'].includes(url.protocol))
      throw new Error('Unsupported HikCentral protocol');
    const headers: Record<string, string> = {};
    if (config.authType === 'basic' && config.username) {
      headers.Authorization =
        'Basic ' +
        Buffer.from(`${config.username}:${config.password}`).toString('base64');
    } else if (config.authType === 'apikey' && config.apiKey) {
      headers[config.apiKeyHeader] = config.apiKey;
    }
    return new Promise((resolve, reject) => {
      const transport = url.protocol === 'https:' ? https : http;
      const req = transport.request(
        url,
        {
          method: 'GET',
          headers,
          rejectUnauthorized: config.rejectUnauthorized,
          signal: AbortSignal.timeout(30000),
        },
        (res) => {
          if ((res.statusCode ?? 500) >= 400) {
            res.resume();
            reject(new Error(`HikCentral returned HTTP ${res.statusCode}`));
            return;
          }
          let data = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            data += chunk;
          });
          res.on('error', reject);
          res.on('end', () => {
            try {
              resolve(JSON.parse(data) as unknown);
            } catch {
              resolve({ raw: data });
            }
          });
        },
      );
      req.on('error', reject);
      req.setTimeout(30000, () =>
        req.destroy(new Error('HikCentral request timeout')),
      );
      req.end();
    });
  }
}
