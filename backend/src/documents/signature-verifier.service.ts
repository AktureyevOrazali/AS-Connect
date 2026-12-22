import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readCmsTimestamp } from './cms-timestamp';

interface Certificate {
  valid?: boolean;
  keyUsage?: string;
  serialNumber?: string;
  signature?: string;
  issuer?: { dn?: string };
  subject?: { iin?: string; commonName?: string };
  revocations?: { by?: string; revoked?: boolean }[];
}
interface CmsResult {
  status?: number;
  valid?: boolean;
  data?: string;
  signers?: {
    status?: string;
    certificates?: Certificate[];
    tsp?: { genTime?: string };
  }[];
}
interface EzSignerResult {
  code?: string | number;
  responseObject?: {
    signerInfos?: {
      iin?: string;
      name?: string;
      serialNumber?: string;
      validSignature?: boolean;
      validTimestamp?: boolean;
      certificateVerificationResult?: { valid?: boolean };
      signatureVerificationResult?: { valid?: boolean };
      tspVerificationResult?: { valid?: boolean };
    }[];
  };
}

@Injectable()
export class SignatureVerifierService {
  constructor(private readonly config: ConfigService) {}

  configured() {
    return true;
  }

  recheckConfigured() {
    return !!this.config.get<string>('NCANODE_URL');
  }

  private assertIdentity(actual: unknown, expected: string) {
    if (typeof actual !== 'string' || actual.trim() !== expected)
      throw new BadRequestException(
        'ИИН владельца ЭЦП не совпадает с ИИН подписывающего сотрудника',
      );
  }

  private async verifyEzSigner(
    cms: string,
    content: string,
    expectedIin: string,
  ) {
    const data = new FormData();
    data.append(
      'signData',
      new Blob([Buffer.from(cms, 'base64')], {
        type: 'application/pkcs7-mime',
      }),
      'document.cms',
    );
    const request = async (path: string) => {
      try {
        const response = await fetch(`https://ezsigner.kz/${path}`, {
          method: 'POST',
          body: data,
          signal: AbortSignal.timeout(30000),
          redirect: 'error',
        });
        if (!response.ok) throw new Error('unavailable');
        return response;
      } catch {
        throw new ServiceUnavailableException(
          'ezSigner недоступен. Подпись не сохранена; повторите проверку позже.',
        );
      }
    };
    const response = await request('checkSign');
    let result: EzSignerResult;
    try {
      result = (await response.json()) as EzSignerResult;
      if (!result || typeof result !== 'object')
        throw new Error('invalid response');
    } catch {
      throw new ServiceUnavailableException(
        'ezSigner вернул некорректный ответ. Подпись не сохранена.',
      );
    }
    const signers = result.responseObject?.signerInfos;
    const signer = signers?.length === 1 ? signers[0] : undefined;
    if (
      String(result.code) !== '200' ||
      !signer ||
      signer.validSignature !== true ||
      signer.certificateVerificationResult?.valid !== true ||
      signer.signatureVerificationResult?.valid !== true
    )
      throw new BadRequestException(
        'ezSigner не подтвердил действительность ЭЦП и сертификата',
      );
    if (
      signer.validTimestamp !== true ||
      signer.tspVerificationResult?.valid !== true
    )
      throw new BadRequestException(
        'Нет действительной метки времени. Подпишите файл в ezSigner с меткой времени.',
      );
    this.assertIdentity(signer.iin, expectedIin);
    const extracted = Buffer.from(
      await (await request('extractSrc')).arrayBuffer(),
    );
    if (!extracted.equals(Buffer.from(content, 'utf8')))
      throw new BadRequestException('Подпись относится к другому документу');
    return {
      signerName: typeof signer.name === 'string' ? signer.name : 'Подписант',
      serialNumber:
        typeof signer.serialNumber === 'string' ? signer.serialNumber : '',
    };
  }

  private async request(
    path: string,
    body: Record<string, unknown>,
    timeoutMs = 20000,
  ): Promise<CmsResult> {
    const url = this.config.get<string>('NCANODE_URL');
    if (!url)
      throw new ServiceUnavailableException('Сервер проверки ЭЦП не подключён');
    try {
      const response = await fetch(`${url.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'error',
      });
      if (!response.ok) throw new Error('verification failed');
      const result: unknown = await response.json();
      if (!result || typeof result !== 'object' || Array.isArray(result))
        throw new Error('invalid response');
      return result;
    } catch {
      throw new ServiceUnavailableException('Сервер проверки ЭЦП недоступен');
    }
  }

  async verify(cms: string, content: string, expectedIin: string) {
    if (!/^\d{12}$/.test(expectedIin || ''))
      throw new BadRequestException(
        'Для подписи привяжите учётную запись к карточке сотрудника с корректным ИИН',
      );
    if (!this.recheckConfigured())
      return this.verifyEzSigner(cms, content, expectedIin);
    const { iin, signerName, serialNumber } = await this.verifyWithNcanode(
      cms,
      content,
    );
    this.assertIdentity(iin, expectedIin);
    return { signerName, serialNumber };
  }

  async recheck(cms: string, content: string | Buffer, serialNumber: string) {
    const verified = await this.verifyWithNcanode(cms, content);
    if (
      !verified.serialNumber ||
      verified.serialNumber.trim().toLowerCase() !==
        serialNumber.trim().toLowerCase()
    )
      throw new BadRequestException('Сертификат подписи изменился');
    let timestamp: ReturnType<typeof readCmsTimestamp>;
    try {
      timestamp = readCmsTimestamp(cms);
    } catch {
      throw new BadRequestException('Не удалось разобрать метку времени ЭЦП');
    }
    if (!timestamp && !verified.timestampTime)
      return { signerName: verified.signerName };

    // The outer CMS check binds the token to the document signature. Verify
    // the token as its own CMS as well, with the configured trusted issuers.
    if (
      !timestamp ||
      timestamp.time !== Date.parse(verified.timestampTime ?? '')
    )
      throw new BadRequestException('Метка времени не подтверждена');
    const tsa = await this.verifyNcanodeCms(timestamp.cms, 12000);
    if (
      !verified.issuer ||
      tsa.certificate.issuer?.dn !== verified.issuer ||
      tsa.certificate.signature !== timestamp.certificateSignature
    )
      throw new BadRequestException(
        'Сертификат службы метки времени не подтверждён',
      );
    return {
      signerName: verified.signerName,
      signedAt: new Date(timestamp.time),
    };
  }

  private async verifyWithNcanode(cms: string, content: string | Buffer) {
    const extracted = await this.request('/cms/extract', { cms });
    const expected =
      typeof content === 'string' ? Buffer.from(content) : content;
    if (
      extracted.status !== 200 ||
      typeof extracted.data !== 'string' ||
      extracted.data !== expected.toString('base64')
    )
      throw new BadRequestException('Подпись относится к другому документу');
    const { certificate, timestampTime } = await this.verifyNcanodeCms(cms);
    if (certificate.keyUsage !== 'SIGN')
      throw new BadRequestException('Сертификат не предназначен для ЭЦП');
    return {
      iin: certificate.subject?.iin,
      signerName:
        typeof certificate.subject?.commonName === 'string'
          ? certificate.subject.commonName
          : 'Подписант',
      serialNumber:
        typeof certificate.serialNumber === 'string'
          ? certificate.serialNumber
          : '',
      issuer: certificate.issuer?.dn,
      timestampTime,
    };
  }

  private async verifyNcanodeCms(cms: string, timeoutMs?: number) {
    const verified = await this.request(
      '/cms/verify',
      { cms, revocationCheck: ['CRL'] },
      timeoutMs,
    );
    const signer =
      verified.signers?.length === 1 ? verified.signers[0] : undefined;
    const cert = signer?.certificates?.[0];
    if (
      verified.status !== 200 ||
      verified.valid !== true ||
      !cert ||
      cert.valid !== true ||
      signer?.status !== 'VALID' ||
      !signer.certificates?.every((item) => item?.valid === true)
    )
      throw new BadRequestException(
        'ЭЦП или цепочка сертификатов недействительна',
      );
    if (
      !Array.isArray(cert.revocations) ||
      !cert.revocations.some(
        (item) => item && item.by === 'CRL' && item.revoked === false,
      ) ||
      cert.revocations.some((item) => !item || item.revoked !== false)
    )
      throw new BadRequestException('Не подтверждён статус отзыва сертификата');
    return { certificate: cert, timestampTime: signer.tsp?.genTime };
  }
}
