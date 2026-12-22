import { UploadDropzone } from './bencho/UploadDropzone';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AnchoredPopup } from './AnchoredPopup';
import { isAxiosError } from 'axios';
import { Image as ImageIcon, Mic, Paperclip, Send, Smile, Square, Trash2, X } from '../icons';
import { communityApi, type CreateMessageDto, type UploadResult } from '../api/community';
import { mediaEnvironmentError } from '../utils/mediaAccess';

function DraftPhoto({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const objectUrl = URL.createObjectURL(file); setUrl(objectUrl); return () => URL.revokeObjectURL(objectUrl); }, [file]);
  return url ? <img className="cm-draft-photo" src={url} alt={file.name} /> : null;
}

export function CommunityComposer({ onSend, placeholder = 'Сообщение', publication = false, onPendingChange }: { onSend: (dto: CreateMessageDto) => Promise<void>; placeholder?: string; publication?: boolean; onPendingChange?: (pending: boolean) => void }) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [voice, setVoice] = useState<{ file: File; seconds: number; url: string } | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiTrigger = useRef<HTMLButtonElement>(null);
  const emojiId = useId();
  const input = useRef<HTMLInputElement>(null);
  const photos = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const voiceUrl = useRef<string | null>(null);
  const alive = useRef(true);
  const cancelled = useRef(false);
  const starting = useRef(false);
  const uploadedFiles = useRef(new Map<File, UploadResult>());
  useEffect(() => {
    const element = textarea.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(130, element.scrollHeight)}px`;
  }, [text, recording]);
  const upload = async (file: File) => {
    const existing = uploadedFiles.current.get(file);
    if (existing) return existing;
    const result = await communityApi.uploadFile(file);
    uploadedFiles.current.set(file, result);
    return result;
  };

  const stopTracks = () => { stream.current?.getTracks().forEach(track => track.stop()); stream.current = null; if (timer.current) clearInterval(timer.current); timer.current = null; };
  useEffect(() => { alive.current = true; return () => {
    alive.current = false; cancelled.current = true;
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stopTracks(); if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current);
  }; }, []);

  const startVoice = async () => {
    if (starting.current) return;
    starting.current = true; setError('');
    try {
      const unavailable = mediaEnvironmentError();
      if (unavailable) throw new Error(unavailable);
      if (!window.MediaRecorder) throw new Error('Запись недоступна в этом браузере.');
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(type => MediaRecorder.isTypeSupported(type));
      const next = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      recorder.current = next; const chunks: Blob[] = []; const startedAt = Date.now(); cancelled.current = false;
      next.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      next.onerror = () => { cancelled.current = true; stopTracks(); setRecording(false); setError('Не удалось записать аудио.'); };
      next.onstop = () => {
        stopTracks(); if (!alive.current || cancelled.current) return;
        const blob = new Blob(chunks, { type: next.mimeType });
        if (!blob.size) { setError('Запись пустая.'); setRecording(false); return; }
        const extension = next.mimeType.includes('mp4') ? 'm4a' : next.mimeType.includes('ogg') ? 'ogg' : 'webm';
        const file = new File([blob], `voice-${Date.now()}.${extension}`, { type: blob.type });
        const url = URL.createObjectURL(blob); voiceUrl.current = url;
        setVoice({ file, seconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000)), url }); setRecording(false);
      };
      next.start(); setSeconds(0); setRecording(true);
      timer.current = setInterval(() => { setSeconds(Math.floor((Date.now() - startedAt) / 1000)); if (Date.now() - startedAt >= 300000 && next.state === 'recording') next.stop(); }, 1000);
    } catch (err) {
      stopTracks(); setError(err instanceof DOMException && err.name === 'NotAllowedError' ? 'Разрешите доступ к микрофону для записи.' : err instanceof Error ? err.message : 'Микрофон недоступен.');
    } finally { starting.current = false; }
  };

  const clearVoice = () => { if (voiceUrl.current) URL.revokeObjectURL(voiceUrl.current); voiceUrl.current = null; setVoice(null); };
  const send = async () => {
    if (pending || recording || (!text.trim() && !files.length && !voice)) return;
    setError(''); setPending(true); onPendingChange?.(true);
    try {
      let dto: CreateMessageDto;
      if (voice) {
        const uploaded = await upload(voice.file);
        dto = { type: 'VOICE', text: text.trim() || undefined, contentUrl: uploaded.path, mimeType: uploaded.mimeType, duration: voice.seconds };
      } else {
        const attachments = [];
        for (const file of files) attachments.push(await upload(file));
        dto = { type: attachments.length ? 'FILE' : 'TEXT', text: text.trim() || undefined, ...(attachments.length ? { attachments } : {}) };
      }
      await onSend(dto);
      if (alive.current) { setText(''); setFiles([]); clearVoice(); setEmojiOpen(false); uploadedFiles.current.clear(); }
    } catch (err) {
      if (alive.current) setError(isAxiosError(err) && typeof err.response?.data?.message === 'string' ? err.response.data.message : 'Не удалось отправить. Попробуйте ещё раз.');
    } finally { if (alive.current) setPending(false); onPendingChange?.(false); }
  };
  const submit = (event: FormEvent) => { event.preventDefault(); void send(); };
  const addFiles = (selected: File[]) => {
    if (selected.some(file => file.size > 50 * 1024 * 1024)) { setError('Максимальный размер файла — 50 МБ.'); return; }
    if (files.length + selected.length > 10) { setError('Можно прикрепить до 10 файлов.'); return; }
    setError(''); setFiles(previous => [...previous, ...selected]);
  };

  return <UploadDropzone disabled={pending || recording || !!voice} onFiles={addFiles}><form className={`cm-composer${publication ? ' cm-publication-composer' : ''}`} onSubmit={submit} aria-busy={pending}>
    {error && <p className="cm-error" role="alert">{error}</p>}
    {files.length > 0 && <div className="cm-drafts">{files.map((file, index) => <div key={`${file.name}-${index}`}>{file.type.startsWith('image/') ? <DraftPhoto file={file} /> : <Paperclip size={14} />}<span>{file.name}</span><button type="button" disabled={pending} onClick={() => setFiles(files.filter((_, i) => i !== index))} aria-label={`Убрать ${file.name}`}><X size={14} /></button></div>)}</div>}
    {voice && <div className="cm-voice-preview"><audio src={voice.url} controls aria-label="Прослушать запись" /><button type="button" className="cm-icon" disabled={pending} aria-label="Удалить запись" onClick={clearVoice}><Trash2 size={18} /></button></div>}
    {recording ? <div className="cm-recording bencho-voice-note"><span className="bencho-voice-wave" aria-hidden="true">▂ ▅ ▃ ▇ ▄ ▆ ▂ ▅ ▃ ▇</span><span className="cm-record-dot" /><span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span><button type="button" className="cm-icon" aria-label="Завершить запись" onClick={() => recorder.current?.stop()}><Square size={18} /></button><button type="button" className="cm-icon" aria-label="Отменить запись" onClick={() => { cancelled.current = true; recorder.current?.stop(); stopTracks(); setRecording(false); }}><X size={18} /></button></div> : <div className="cm-compose-row">
      <button type="button" className="cm-icon" title="Фото, видео или файл" aria-label="Прикрепить файл" disabled={pending || !!voice} onClick={() => input.current?.click()}><Paperclip size={20} /></button>
      <button type="button" className="cm-icon" title="Отправить фото" aria-label="Прикрепить фото" disabled={pending || !!voice} onClick={() => photos.current?.click()}><ImageIcon size={20} /></button>
      <textarea ref={textarea} aria-label={placeholder} placeholder={placeholder} value={text} disabled={pending} rows={publication ? 6 : 1} maxLength={10000} onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (!publication ? !event.shiftKey : event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
      <button ref={emojiTrigger} type="button" className="cm-icon cm-emoji-toggle" aria-label="Эмодзи" aria-haspopup="menu" aria-expanded={emojiOpen} aria-controls={emojiOpen ? emojiId : undefined} disabled={pending} onClick={() => setEmojiOpen(!emojiOpen)}><Smile size={20} /></button>
      {publication && !voice && <button type="button" className="cm-icon" aria-label="Записать голосовое" disabled={pending} onClick={() => void startVoice()}><Mic size={20} /></button>}
      {publication ? <button type="submit" className="cm-primary cm-publish-submit" disabled={pending || (!text.trim() && !files.length && !voice)}>{pending ? 'Публикуем…' : 'Опубликовать'}<Send size={17} /></button> : text.trim() || files.length || voice ? <button type="submit" className="cm-icon cm-send" disabled={pending} aria-label="Отправить">{pending ? <span className="cm-spinner" /> : <Send size={18} />}</button> : <button type="button" className="cm-icon" aria-label="Записать голосовое" disabled={pending} onClick={() => void startVoice()}><Mic size={20} /></button>}
    </div>}
    {emojiOpen && !recording && <AnchoredPopup anchor={emojiTrigger} onDismiss={() => setEmojiOpen(false)} id={emojiId} className="emoji-popup" role="menu" aria-label="Эмодзи">{['👍', '❤️', '😂', '🎉', '🔥', '👏', '🙂', '🙏'].map(emoji => <button key={emoji} type="button" onClick={() => { setText(value => value + emoji); setEmojiOpen(false); textarea.current?.focus(); }}>{emoji}</button>)}</AnchoredPopup>}
    <input ref={input} type="file" className="cm-hidden" multiple accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" onChange={event => {
      const selected = Array.from(event.target.files ?? []); event.target.value = '';
      addFiles(selected);
    }} />
    <input ref={photos} type="file" className="cm-hidden" multiple accept="image/*" onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
  </form></UploadDropzone>;
}
