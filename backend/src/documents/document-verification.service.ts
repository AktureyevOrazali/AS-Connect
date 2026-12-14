import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { testSignatureSerial } from './test-signature';

@Injectable()
export class DocumentVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  token(id: string, hash: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`document-verification:v1:${id.toLowerCase()}:${hash}`)
      .digest('base64url');
  }

  async verify(id: string, authorization?: string) {
    const unavailable = () =>
      new NotFoundException('Ссылка проверки недоступна');
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(
      authorization ?? '',
    )?.[1];
    if (!token) throw unavailable();

    const doc = await this.prisma.document.findFirst({
      where: {
        id: id.toLowerCase(),
        rejected: false,
        status: { notIn: ['Создано', 'Черновик', 'Отклонено', 'Отказано'] },
      },
      select: {
        signing: { select: { hash: true, signerName: true, verifiedAt: true, serialNumber: true } },
        approvalSteps: {
          where: { state: 'signed' },
          orderBy: { position: 'asc' },
          select: { hash: true, signerName: true, signedAt: true, serialNumber: true },
        },
      },
    });
    if (!doc?.signing) throw unavailable();
    const final = doc.signing;
    if (
      !timingSafeEqual(
        Buffer.from(token),
        Buffer.from(this.token(id, final.hash)),
      )
    )
      throw unavailable();

    const signers = doc.approvalSteps.flatMap(
      ({ hash, signerName, signedAt, serialNumber }) =>
        hash === final.hash && signerName && signedAt
          ? [{ name: signerName, verifiedAt: signedAt, serialNumber }]
          : [],
    );
    if (
      final.signerName &&
      final.verifiedAt &&
      !signers.some(
        ({ name, verifiedAt }) =>
          name === final.signerName &&
          verifiedAt.getTime() === final.verifiedAt?.getTime(),
      )
    ) {
      signers.push({ name: final.signerName, verifiedAt: final.verifiedAt, serialNumber: final.serialNumber });
    }
    if (!signers.length) throw unavailable();

    return signers.map(({ name, verifiedAt, serialNumber }) => ({
      name,
      verifiedAt,
      status: serialNumber === testSignatureSerial ? 'simulated' as const : 'verified' as const,
    }));
  }
}
