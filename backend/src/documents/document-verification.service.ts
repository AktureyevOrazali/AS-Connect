import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SignatureVerifierService } from './signature-verifier.service';
import { testSignatureSerial } from './test-signature';

@Injectable()
export class DocumentVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly signatureVerifier: SignatureVerifierService,
  ) {}

  token(id: string, hash: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`document-verification:v1:${id.toLowerCase()}:${hash}`)
      .digest('base64url');
  }

  async verify(id: string, authorization?: string, recheck = false) {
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
        signing: {
          select: {
            hash: true,
            signerName: true,
            verifiedAt: true,
            serialNumber: true,
            content: recheck,
            cms: recheck,
          },
        },
        approvalSteps: {
          where: { state: 'signed' },
          orderBy: { position: 'asc' },
          select: {
            hash: true,
            signerName: true,
            signedAt: true,
            serialNumber: true,
            cms: recheck,
          },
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
      ({ hash, signerName, signedAt, serialNumber, cms }) =>
        hash === final.hash && signerName && signedAt
          ? [{ name: signerName, verifiedAt: signedAt, serialNumber, cms }]
          : [],
    );
    if (final.signerName && final.verifiedAt) {
      const matchingStep = signers.find(
        ({ name, verifiedAt }) =>
          name === final.signerName &&
          verifiedAt.getTime() === final.verifiedAt?.getTime(),
      );
      if (!matchingStep) {
        signers.push({
          name: final.signerName,
          verifiedAt: final.verifiedAt,
          serialNumber: final.serialNumber,
          cms: final.cms,
        });
      } else if (
        recheck &&
        !matchingStep.cms &&
        (!matchingStep.serialNumber ||
          matchingStep.serialNumber === final.serialNumber)
      ) {
        matchingStep.cms = final.cms;
        matchingStep.serialNumber = final.serialNumber;
      }
    }
    if (!signers.length) throw unavailable();

    const content = recheck ? final.content : undefined;
    const matchesVersion =
      typeof content === 'string' &&
      createHash('sha256').update(content).digest('hex') === final.hash;
    return Promise.all(
      signers.map(async ({ name, verifiedAt, serialNumber, cms }) => {
        const signer = { name, verifiedAt };
        if (serialNumber === testSignatureSerial)
          return { ...signer, status: 'simulated' as const };
        if (!recheck) return { ...signer, status: 'verified' as const };
        if (!cms || !serialNumber || typeof content !== 'string')
          return { ...signer, status: 'missing' as const };
        if (!matchesVersion)
          return { ...signer, status: 'not_confirmed' as const };
        if (!this.signatureVerifier.recheckConfigured())
          return { ...signer, status: 'unavailable' as const };

        try {
          const checked = await this.signatureVerifier.recheck(
            cms,
            content,
            serialNumber,
          );
          return {
            ...signer,
            name: checked.signerName,
            status: 'confirmed' as const,
            ...(checked.signedAt && { signedAt: checked.signedAt }),
            recheckedAt: new Date(),
          };
        } catch (error) {
          if (error instanceof BadRequestException)
            return { ...signer, status: 'not_confirmed' as const };
          if (error instanceof ServiceUnavailableException)
            return { ...signer, status: 'unavailable' as const };
          throw error;
        }
      }),
    );
  }
}
