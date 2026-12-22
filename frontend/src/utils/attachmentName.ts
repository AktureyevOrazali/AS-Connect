export function attachmentName(name: string): string {
  // Older uploads stored multipart UTF-8 bytes as Latin-1 characters.
  if (/[\u0100-\uffff]/.test(name) || !/[\u0080-\u00ff]/.test(name)) return name;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      Uint8Array.from(name, char => char.charCodeAt(0)),
    );
  } catch {
    return name;
  }
}
