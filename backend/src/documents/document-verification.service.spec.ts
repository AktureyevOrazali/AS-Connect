import { type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentVerificationController } from './document-verification.controller';
import { DocumentVerificationService } from './document-verification.service';
import { testSignatureSerial } from './test-signature';

describe('Public document verification', () => {
  const id = '6872528e-a577-48d1-822f-86b05d3255cc';
  const hash = 'a'.repeat(64);
  const otherHash = 'b'.repeat(64);
  const date = new Date('2026-12-10T07:00:00Z');
  const path = `/api/document-verification/${id}`;
  const findFirst = jest.fn();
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
      ],
    }).compile();
    service = module.get(DocumentVerificationService);
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    server = app.getHttpServer() as Server;
  });

  beforeEach(() => {
    findFirst.mockReset().mockResolvedValue({
      signing: {
        hash,
        signerName: 'Директор',
        verifiedAt: date,
        cms: 'private',
      },
      approvalSteps: [
        { hash, signerName: 'Автор', signedAt: date, serialNumber: 'private' },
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
      signing: { hash, signerName: 'Тестовый автор', verifiedAt: date, serialNumber: testSignatureSerial },
      approvalSteps: [{ hash, signerName: 'Тестовый автор', signedAt: date, serialNumber: testSignatureSerial }],
    });
    await request(server)
      .get(path)
      .set('Authorization', `Bearer ${service.token(id, hash)}`)
      .expect(200, [{ name: 'Тестовый автор', verifiedAt: date.toISOString(), status: 'simulated' }]);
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
