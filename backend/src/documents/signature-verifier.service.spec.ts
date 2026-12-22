/* fetch spy call arguments are untyped in Jest. */
/* eslint-disable @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument */
import { ConfigService } from '@nestjs/config';
import * as cmsTimestamp from './cms-timestamp';
import { SignatureVerifierService } from './signature-verifier.service';

describe('Document CMS verification', () => {
  const iin = '123456789012';
  const content = '{"documentId":"version-one"}';
  let service: SignatureVerifierService;
  let fetchMock: jest.SpyInstance;
  const valid = () => ({
    status: 200,
    valid: true,
    signers: [
      {
        status: 'VALID',
        certificates: [
          {
            valid: true,
            keyUsage: 'SIGN',
            serialNumber: 'serial',
            issuer: { dn: 'CN=НУЦ РК' },
            signature: 'certificate-signature',
            subject: { iin, commonName: 'Руководитель' },
            revocations: [
              { by: 'OCSP', revoked: false },
              { by: 'CRL', revoked: false },
            ],
          },
        ],
      },
    ],
  });
  const response = (body: unknown) => ({
    ok: true,
    json: () => Promise.resolve(body),
  });
  function mockVerification(body: unknown) {
    fetchMock
      .mockResolvedValueOnce(
        response({
          status: 200,
          data: Buffer.from(content).toString('base64'),
        }),
      )
      .mockResolvedValueOnce(response(body));
  }
  beforeEach(() => {
    service = new SignatureVerifierService(
      new ConfigService({ NCANODE_URL: 'http://127.0.0.1:14579' }),
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());
  it('accepts verified CMS while preserving revocation checks', async () => {
    mockVerification(valid());
    await expect(service.verify('CMS', content, iin)).resolves.toEqual({
      signerName: 'Руководитель',
      serialNumber: 'serial',
    });
    expect(fetchMock.mock.calls[1][0]).toBe(
      'http://127.0.0.1:14579/cms/verify',
    );
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      cms: 'CMS',
      revocationCheck: ['CRL'],
    });
  });
  it('rejects a signature over a different version before certificate verification', async () => {
    fetchMock.mockResolvedValueOnce(
      response({ status: 200, data: 'different' }),
    );
    await expect(service.verify('CMS', content, iin)).rejects.toThrow(
      'другому документу',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('rejects a different certificate IIN', async () => {
    const result = valid();
    result.signers[0].certificates[0].subject.iin = '000000000000';
    mockVerification(result);
    await expect(service.verify('CMS', content, iin)).rejects.toThrow('ИИН');
  });
  it('rechecks CMS against the certificate serial saved at signing', async () => {
    jest.spyOn(cmsTimestamp, 'readCmsTimestamp').mockReturnValue(undefined);
    mockVerification(valid());
    await expect(service.recheck('CMS', content, 'SERIAL')).resolves.toEqual({
      signerName: 'Руководитель',
    });

    mockVerification(valid());
    await expect(service.recheck('CMS', content, 'another')).rejects.toThrow(
      'Сертификат подписи изменился',
    );
  });
  it.each(['trusted', 'foreign_issuer', 'unbound', 'revoked'])(
    'checks the timestamp token independently: %s',
    async (scenario) => {
      const date = new Date('2026-12-15T08:09:10Z');
      jest.spyOn(cmsTimestamp, 'readCmsTimestamp').mockReturnValue({
        cms: 'TOKEN',
        time: date.getTime(),
        certificateSignature: 'certificate-signature',
      });
      const outer = valid();
      mockVerification({
        ...outer,
        signers: [
          {
            ...outer.signers[0],
            tsp: {
              genTime:
                scenario === 'unbound'
                  ? '2026-12-15T08:09:11Z'
                  : date.toISOString(),
            },
          },
        ],
      });
      const tsa = valid();
      const certificate = tsa.signers[0].certificates[0];
      certificate.keyUsage = 'UNKNOWN';
      if (scenario === 'foreign_issuer') certificate.issuer.dn = 'CN=OTHER';
      if (scenario === 'revoked') certificate.revocations[0].revoked = true;
      fetchMock.mockResolvedValueOnce(response(tsa));

      const result = service.recheck('CMS', content, 'serial');
      if (scenario === 'trusted') {
        await expect(result).resolves.toEqual({
          signerName: 'Руководитель',
          signedAt: date,
        });
        expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({
          cms: 'TOKEN',
          revocationCheck: ['CRL'],
        });
      } else {
        await expect(result).rejects.toThrow();
        if (scenario === 'unbound') expect(fetchMock).toHaveBeenCalledTimes(2);
      }
    },
  );
  it('never sends a public recheck to ezSigner', async () => {
    service = new SignatureVerifierService(new ConfigService({}));
    await expect(service.recheck('CMS', content, 'serial')).rejects.toThrow(
      'не подключён',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each(['invalid', 'chain', 'key', 'multiple', 'revoked', 'unchecked'])(
    'rejects %s certificates',
    async (kind) => {
      const result = valid();
      const cert = result.signers[0].certificates[0];
      if (kind === 'invalid') result.valid = false;
      if (kind === 'chain') cert.valid = false;
      if (kind === 'key') cert.keyUsage = 'AUTH';
      if (kind === 'multiple') result.signers.push(result.signers[0]);
      if (kind === 'revoked') cert.revocations[0].revoked = true;
      if (kind === 'unchecked') cert.revocations = [];
      mockVerification(result);
      await expect(service.verify('CMS', content, iin)).rejects.toThrow();
    },
  );
  it('uses ezSigner when NCANode is not configured', async () => {
    service = new SignatureVerifierService(new ConfigService({}));
    expect(service.configured()).toBe(true);
    fetchMock.mockResolvedValueOnce(
      response({
        code: '200',
        responseObject: {
          signerInfos: [
            {
              iin,
              name: 'Руководитель',
              serialNumber: 'serial',
              validSignature: true,
              validTimestamp: true,
              certificateVerificationResult: { valid: true },
              signatureVerificationResult: { valid: true },
              tspVerificationResult: { valid: true },
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValueOnce({
      ok: true,
      arrayBuffer: () => Promise.resolve(Buffer.from(content)),
    });
    await expect(service.verify('Q01T', content, iin)).resolves.toEqual({
      signerName: 'Руководитель',
      serialNumber: 'serial',
    });
    expect(fetchMock.mock.calls[0][0]).toBe('https://ezsigner.kz/checkSign');
    expect(fetchMock.mock.calls[1][0]).toBe('https://ezsigner.kz/extractSrc');
  });
  it.each([
    'certificate',
    'signature',
    'timestamp',
    'content',
    'multiple',
    'identity',
  ])('ezSigner rejects %s failures', async (kind) => {
    service = new SignatureVerifierService(new ConfigService({}));
    const signer = {
      iin: kind === 'identity' ? '000000000000' : iin,
      validSignature: true,
      validTimestamp: true,
      certificateVerificationResult: { valid: kind !== 'certificate' },
      signatureVerificationResult: { valid: kind !== 'signature' },
      tspVerificationResult: { valid: kind !== 'timestamp' },
    };
    fetchMock.mockResolvedValueOnce(
      response({
        code: '200',
        responseObject: {
          signerInfos: kind === 'multiple' ? [signer, signer] : [signer],
        },
      }),
    );
    fetchMock.mockResolvedValueOnce({
      ok: true,
      arrayBuffer: () => Promise.resolve(Buffer.from('different')),
    });
    await expect(service.verify('Q01T', content, iin)).rejects.toThrow();
  });
  it('rejects NCANode certificates without an IIN', async () => {
    const result = valid();
    const cert = result.signers[0].certificates[0];
    mockVerification({
      ...result,
      signers: [
        {
          ...result.signers[0],
          certificates: [{ ...cert, subject: { commonName: 'Руководитель' } }],
        },
      ],
    });
    await expect(service.verify('CMS', content, iin)).rejects.toThrow('ИИН');
  });
  it.each([null, 'unexpected'])(
    'fails closed for malformed ezSigner response %s',
    async (body) => {
      service = new SignatureVerifierService(new ConfigService({}));
      fetchMock.mockResolvedValueOnce(response(body));
      await expect(service.verify('Q01T', content, iin)).rejects.toThrow(
        'некорректный ответ',
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );
  it('fails closed when the service is unreachable', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(service.verify('CMS', content, iin)).rejects.toThrow(
      'недоступен',
    );
  });
});
