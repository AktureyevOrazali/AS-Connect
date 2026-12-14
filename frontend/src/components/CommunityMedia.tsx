import { useEffect, useState } from 'react';
import { Download, FileText } from '../icons';
import { communityApi } from '../api/community';

export function CommunityMedia({ path, mimeType, name = 'Вложение' }: { path: string; mimeType?: string | null; name?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController(); let objectUrl: string | undefined;
    setUrl(null); setFailed(false);
    void communityApi.media(path, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [path]);
  if (failed) return <span className="cm-media-error">Вложение недоступно</span>;
  if (!url) return <div className="cm-media-loading" aria-label="Загрузка вложения" />;
  if (mimeType?.startsWith('image/')) return <a href={url} target="_blank" rel="noreferrer" className="cm-image"><img src={url} alt={name} loading="lazy" /></a>;
  if (mimeType?.startsWith('video/')) return <video src={url} controls playsInline preload="metadata" className="cm-video" aria-label={name} />;
  if (mimeType?.startsWith('audio/')) return <audio src={url} controls preload="metadata" className="cm-audio" aria-label={name} />;
  return <a className="cm-file" href={url} download={name}><FileText size={22} /><span>{name}</span><Download size={16} /></a>;
}
