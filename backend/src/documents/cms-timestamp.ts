import {
  AuthorityKeyIdentifier,
  Certificate,
  ContentInfo,
  ExtKeyUsage,
  IssuerAndSerialNumber,
  SignedData,
  TSTInfo,
} from 'pkijs';

const signatureTimestampOid = '1.2.840.113549.1.9.16.2.14';
const timestampInfoOid = '1.2.840.113549.1.9.16.1.4';
const extendedKeyUsageOid = '2.5.29.37';
const authorityKeyIdentifierOid = '2.5.29.35';
const timestampingOid = '1.3.6.1.5.5.7.3.8';

function signerCertificate(data: SignedData) {
  const [{ sid }] = data.signerInfos;
  if (!(sid instanceof IssuerAndSerialNumber))
    throw new Error(
      'Expected issuer and serial number for signing certificate',
    );
  const certificates = (data.certificates ?? []).filter(
    (cert): cert is Certificate =>
      cert instanceof Certificate &&
      cert.issuer.isEqual(sid.issuer) &&
      cert.serialNumber.isEqual(sid.serialNumber),
  );
  if (certificates.length !== 1)
    throw new Error('Signing certificate is missing or ambiguous');
  return certificates[0];
}

function authorityKeyId(certificate: Certificate) {
  const matches = certificate.extensions?.filter(
    ({ extnID }) => extnID === authorityKeyIdentifierOid,
  );
  const extension: unknown = matches?.[0]?.parsedValue;
  if (
    matches?.length !== 1 ||
    !(extension instanceof AuthorityKeyIdentifier) ||
    !extension.keyIdentifier?.valueBlock.valueHexView.length
  )
    throw new Error(
      'Certificate authority key identifier is missing or ambiguous',
    );
  return Buffer.from(extension.keyIdentifier.valueBlock.valueHexView);
}

export function readCmsTimestamp(cms: string) {
  const content = ContentInfo.fromBER(Buffer.from(cms, 'base64'));
  if (content.contentType !== ContentInfo.SIGNED_DATA)
    throw new Error('Expected CMS SignedData');
  const document = new SignedData({ schema: content.content });
  if (document.signerInfos.length !== 1)
    throw new Error('Expected one document signer');
  const [signer] = document.signerInfos;
  const timestamps = (signer.unsignedAttrs?.attributes ?? []).filter(
    ({ type }) => type === signatureTimestampOid,
  );
  if (!timestamps.length) return undefined;
  if (timestamps.length !== 1 || timestamps[0].values.length !== 1)
    throw new Error('Ambiguous signature timestamp');

  const token = new ContentInfo({ schema: timestamps[0].values[0] });
  if (token.contentType !== ContentInfo.SIGNED_DATA)
    throw new Error('Expected timestamp SignedData');
  const timestamp = new SignedData({ schema: token.content });
  if (
    timestamp.encapContentInfo.eContentType !== timestampInfoOid ||
    !timestamp.encapContentInfo.eContent ||
    timestamp.signerInfos.length !== 1
  )
    throw new Error('Invalid timestamp token');
  const certificate = signerCertificate(timestamp);
  const documentCertificate = signerCertificate(document);
  if (
    !certificate.issuer.isEqual(documentCertificate.issuer) ||
    !authorityKeyId(certificate).equals(authorityKeyId(documentCertificate))
  )
    throw new Error(
      'Timestamp and document have different issuing authorities',
    );
  const usages = certificate.extensions?.filter(
    ({ extnID }) => extnID === extendedKeyUsageOid,
  );
  const eku: unknown = usages?.[0]?.parsedValue;
  if (
    usages?.length !== 1 ||
    !usages[0].critical ||
    !(eku instanceof ExtKeyUsage) ||
    eku.keyPurposes.length !== 1 ||
    eku.keyPurposes[0] !== timestampingOid
  )
    throw new Error('Timestamp certificate has the wrong purpose');

  const { genTime } = TSTInfo.fromBER(
    timestamp.encapContentInfo.eContent.getValue(),
  );
  const time = genTime.getTime();
  if (
    !Number.isFinite(time) ||
    time > Date.now() ||
    time < certificate.notBefore.value.getTime() ||
    time > certificate.notAfter.value.getTime()
  )
    throw new Error('Timestamp is outside certificate validity');

  return {
    cms: Buffer.from(token.toSchema().toBER(false)).toString('base64'),
    time,
    certificateSignature: Buffer.from(
      certificate.signatureValue.valueBlock.valueHexView,
    ).toString('base64'),
  };
}
