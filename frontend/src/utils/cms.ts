const formatError = 'Не удалось прочитать CMS-подпись. Выберите файл CMS/PKCS7 или повторите подписание через NCALayer.';

/** Convert a PEM/base64 transport representation without changing signed bytes. */
export function normalizeCms(value: string): string {
  let text = value.trim();
  if (text.startsWith('-----BEGIN')) {
    const pem = /^-----BEGIN (CMS|PKCS7)-----([\s\S]+?)-----END \1-----$/.exec(text);
    if (!pem) throw new Error(formatError);
    text = pem[2];
  }
  text = text.replace(/[\r\n\t ]/g, '');
  if (!text || text.length > 250000 || text.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) throw new Error(formatError);
  if (!text.includes('=')) text = text.padEnd(Math.ceil(text.length / 4) * 4, '=');
  try {
    if (btoa(atob(text)) !== text) throw new Error(formatError);
  } catch { throw new Error(formatError); }
  return text;
}

export function cmsFromFile(bytes: Uint8Array): string {
  // Binary CMS ContentInfo begins with an ASN.1 SEQUENCE; PEM/base64 is text.
  if (bytes[0] === 0x30) return normalizeCms(btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')));
  try { return normalizeCms(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new Error(formatError); }
}
