export function decodeOriginalName(name: string): string {
  // Multipart filenames may arrive as UTF-8 bytes read as Latin-1.
  if (/[\u0100-\uffff]/.test(name) || !/[\u0080-\u00ff]/.test(name))
    return name;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Buffer.from(name, 'latin1'),
    );
  } catch {
    return name;
  }
}
