import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function DocumentVerificationStamp({ url, test = false }: { url: string; test?: boolean }) {
  const [qr, setQr] = useState<{ url: string; image: string }>();
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(url, { scale: 6 }).then(image => {
      if (active) setQr({ url, image });
    }).catch(() => { if (active) setQr(undefined); });
    return () => { active = false; };
  }, [url]);

  return <a className="document-verification-stamp" href={url}>
    {qr?.url === url && <img src={qr.image} width={140} height={140} alt={test ? 'QR-код тестовой подписи' : 'QR-код проверки ЭЦП'} />}
    <span><strong>{test ? 'Открыть тестовую проверку' : 'Проверить ЭЦП'}</strong><small>Отсканируйте QR-код или откройте ссылку</small></span>
  </a>;
}
