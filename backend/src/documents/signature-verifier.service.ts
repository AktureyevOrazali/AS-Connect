import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface Certificate {
  valid?: boolean;
  keyUsage?: string;
  serialNumber?: string;
  subject?: { iin?: string; commonName?: string };
  revocations?: { by?: string; revoked?: boolean }[];
}
interface CmsResult {
  status?: number;
  valid?: boolean;
  data?: string;
  signers?: { status?: string; certificates?: Certificate[] }[];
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
  ): Promise<CmsResult> {
    const url = this.config.get<string>('NCANODE_URL');
    if (!url)
      throw new ServiceUnavailableException('Сервер проверки ЭЦП не подключён');
    try {
      const response = await fetch(`${url.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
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
    if (!this.config.get<string>('NCANODE_URL'))
      return this.verifyEzSigner(cms, content, expectedIin);
    const extracted = await this.request('/cms/extract', { cms });
    if (
      extracted.status !== 200 ||
      typeof extracted.data !== 'string' ||
      extracted.data !== Buffer.from(content, 'utf8').toString('base64')
    )
      throw new BadRequestException('Подпись относится к другому документу');
    const verified = await this.request('/cms/verify', {
      cms,
      revocationCheck: ['OCSP', 'CRL'],
    });
    const signer =
      verified.signers?.length === 1 ? verified.signers[0] : undefined;
    const cert = signer?.certificates?.[0];
    if (
      verified.status !== 200 ||
      verified.valid !== true ||
      !cert ||
      cert.valid !== true ||
      signer?.status !== 'VALID' ||
      cert.keyUsage !== 'SIGN' ||
      !signer.certificates?.every((item) => item?.valid === true)
    )
      throw new BadRequestException(
        'ЭЦП или цепочка сертификатов недействительна',
      );
    if (
      !Array.isArray(cert.revocations) ||
      !cert.revocations.some(
        (item) =>
          item &&
          (item.by === 'OCSP' || item.by === 'CRL') &&
          item.revoked === false,
      ) ||
      cert.revocations.some((item) => !item || item.revoked !== false)
    )
      throw new BadRequestException('Не подтверждён статус отзыва сертификата');
    this.assertIdentity(cert.subject?.iin, expectedIin);
    return {
      signerName:
        typeof cert.subject?.commonName === 'string'
          ? cert.subject.commonName
          : 'Подписант',
      serialNumber:
        typeof cert.serialNumber === 'string' ? cert.serialNumber : '',
    };
  }
}
