import {
  BadRequestException,
  type INestApplication,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentVerificationController } from './document-verification.controller';
import { DocumentVerificationService } from './document-verification.service';
import { SignatureVerifierService } from './signature-verifier.service';
import { testSignatureSerial } from './test-signature';

describe('Public document verification', () => {
  const id = '6872528e-a577-48d1-822f-86b05d3255cc';
  const content = '{"title":"Электронный оригинал"}';
  const hash = createHash('sha256').update(content).digest('hex');
  const otherHash = 'b'.repeat(64);
  const date = new Date('2026-12-10T07:00:00Z');
  const path = `/api/document-verification/${id}`;
  const findFirst = jest.fn();
  const recheck = jest.fn();
  const recheckConfigured = jest.fn();
  let app: INestApplication;
  let server: Server;
  let service: DocumentVerificationService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DocumentVerificationController],
      providers: [
        DocumentVerificationService,
        {
          provide: ConfigService,
          useValue: new ConfigService({ JWT_SECRET: 'test-key' }),
        },
        { provide: PrismaService, useValue: { document: { findFirst } } },
        {
          provide: SignatureVerifierService,
          useValue: { recheck, recheckConfigured },
        },
      ],
    }).compile();
    service = module.get(DocumentVerificationService);
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach(() => {
    recheck.mockReset().mockResolvedValue({ signerName: 'Владелец ЭЦП' });
    recheckConfigured.mockReset().mockReturnValue(true);
    findFirst.mockReset().mockResolvedValue({
      signing: {
        hash,
        content,
        signerName: 'Директор',
        verifiedAt: date,
        serialNumber: 'director-serial',
        cms: 'private',
      },
      approvalSteps: [
        {
          hash,
          signerName: 'Автор',
          signedAt: date,
          serialNumber: 'author-serial',
          cms: 'author-cms',
        },
        {
          hash: otherHash,
          signerName: 'Подписант старой версии',
          signedAt: date,
        },
        { hash, signerName: 'Директор', signedAt: date },
      ],
      comment: 'private',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns only verified signer names, timestamps and status without portal login', async () => {
    await request(server)
      .get(path)
      .set('Authorization', `Bearer ${service.token(id, hash)}`)
      .expect('Cache-Control', 'no-store')
      .expect(200, [
        { name: 'Автор', verifiedAt: date.toISOString(), status: 'verified' },
        {
          name: 'Директор',
          verifiedAt: date.toISOString(),
          status: 'verified',
        },
      ]);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id,
          rejected: false,
          status: { notIn: ['Создано', 'Черновик', 'Отклонено', 'Отказано'] },
        },
      }),
    );
    expect(recheck).not.toHaveBeenCalled();
  });

  it('rechecks the latest version once per signer and keeps CMS and certificate details private', async () => {
    recheck.mockResolvedValueOnce({
      signerName: 'Владелец ЭЦП',
      signedAt: date,
    });
    const response = await request(server)
      .post(`${path}/recheck`)
      .set('Authorization', `Bearer ${service.token(id, hash)}`)
      .expect('Cache-Control', 'no-store')
      .expect(200);

    expect(response.body).toEqual([
      {
        name: 'Владелец ЭЦП',
        verifiedAt: date.toISOString(),
        signedAt: date.toISOString(),
        status: 'confirmed',
        recheckedAt: expect.any(String) as unknown,
      },
      {
        name: 'Владелец ЭЦП',
        verifiedAt: date.toISOString(),
        status: 'confirmed',
        recheckedAt: expect.any(String) as unknown,
      },
    ]);
    expect(recheck.mock.calls).toEqual([
      ['author-cms', content, 'author-serial'],
      ['private', content, 'director-serial'],
    ]);
  });

  it('reports each result independently when verification fails or is unavailable', async () => {
    recheck
      .mockRejectedValueOnce(new BadRequestException())
      .mockRejectedValueOnce(new ServiceUnavailableException());
    await request(server)
      .post(`${path}/recheck`)
      .set('Authorization', `Bearer ${service.token(id, hash)}`)
      .expect(200, [
        {
          name: 'Автор',
          verifiedAt: date.toISOString(),
          status: 'not_confirmed',
        },
        {
          name: 'Директор',
          verifiedAt: date.toISOString(),
          status: 'unavailable',
        },
      ]);
  });

  it.each(['tampered', 'unconfigured', 'simulated', 'missing'])(
    'skips the verification provider for %s signatures',
    async (scenario) => {
      const status = {
        tampered: 'not_confirmed',
        unconfigured: 'unavailable',
        simulated: 'simulated',
        missing: 'missing',
      }[scenario];
      recheckConfigured.mockReturnValue(scenario !== 'unconfigured');
      findFirst.mockResolvedValueOnce({
        signing: {
          hash,
          content: scenario === 'tampered' ? 'changed' : content,
          signerName: 'Автор',
          verifiedAt: date,
          serialNumber:
            scenario === 'simulated' ? testSignatureSerial : 'serial',
          cms: scenario === 'missing' ? null : 'stored-cms',
        },
        approvalSteps: [],
      });
      await request(server)
        .post(`${path}/recheck`)
        .set('Authorization', `Bearer ${service.token(id, hash)}`)
        .expect(200, [
          { name: 'Автор', verifiedAt: date.toISOString(), status },
        ]);
      expect(recheck).not.toHaveBeenCalled();
    },
  );

  it('skips the provider when the recheck token is invalid', async () => {
    await request(server)
      .post(`${path}/recheck`)
      .set('Authorization', `Bearer ${service.token(id, otherHash)}`)
      .expect(404);
    expect(recheck).not.toHaveBeenCalled();
  });

  it('rejects missing tokens, raw document hashes and tokens for other versions or documents', async () => {
    await request(server).get(path).expect(404);
    await request(server)
      .get(path)
      .set('Authorization', `Bearer ${hash}`)
      .expect(404);
    expect(findFirst).not.toHaveBeenCalled();
    for (const token of [
      service.token(id, otherHash),
      service.token('4f9033e1-b957-4e34-bf1e-81b1bb71d725', hash),
    ]) {
      await request(server)
        .get(path)
        .set('Authorization', `Bearer ${token}`)
        .expect(404);
    }
  });

  it('marks simulated signatures without returning the test certificate identifier', async () => {
    findFirst.mockResolvedValueOnce({
      signing: {
        hash,
        signerName: 'Тестовый автор',
        verifiedAt: date,
        serialNumber: testSignatureSerial,
      },
      approvalSteps: [
        {
          hash,
          signerName: 'Тестовый автор',
          signedAt: date,
          serialNumber: testSignatureSerial,
        },
      ],
    });
    await request(server)
      .get(path)
      .set('Authorization', `Bearer ${service.token(id, hash)}`)
      .expect(200, [
        {
          name: 'Тестовый автор',
          verifiedAt: date.toISOString(),
          status: 'simulated',
        },
      ]);
  });

  it('rejects unavailable and unsigned versions', async () => {
    findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      signing: { hash, signerName: null, verifiedAt: null },
      approvalSteps: [],
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      await request(server)
        .get(path)
        .set('Authorization', `Bearer ${service.token(id, hash)}`)
        .expect(404);
    }
  });
});
