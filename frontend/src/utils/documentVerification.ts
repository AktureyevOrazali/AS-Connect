import type { Document } from '../api/documents';

type VerificationSnapshot = { hash: string; verificationToken?: string };

export const isTestSignature = (serialNumber?: string | null) => serialNumber === 'AS-CONNECT-QA-NOT-A-CERTIFICATE';

export function isVerificationTarget(id: string, token: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) &&
    /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function documentVerificationUrl(doc: Document, snapshot: VerificationSnapshot | null | undefined, origin: string | undefined) {
  if (!origin || !snapshot?.verificationToken || !doc.signing || doc.signing.hash !== snapshot.hash ||
    doc.rejected || ['Создано', 'Черновик', 'Отклонено', 'Отказано'].includes(doc.status) ||
    !isVerificationTarget(doc.id, snapshot.verificationToken)) return undefined;
  const hasSignature = (doc.signing.verifiedAt && doc.signing.signerName) || doc.approvalSteps?.some(step =>
    step.state === 'signed' && step.hash === snapshot.hash && step.signedAt && step.signerName);
  if (hasSignature) return new URL(`/verify-document/${doc.id}#${snapshot.verificationToken}`, origin).href;
}
