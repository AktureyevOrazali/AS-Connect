import { Huddle } from './bencho/Huddle';
import { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff, X } from 'lucide-react';
import { DialogShell } from './DialogShell';
import { communityCallsApi, type CallSignal, type CommunityCall } from '../api/communityCalls';
import { communityApi } from '../api/community';
import { useAuthStore } from '../store/auth';
import { useCommunityCallStore } from '../store/communityCall';
import { useDeviceAlerts } from '../store/deviceAlerts';
import { deliverAlert, playAlertTone } from '../utils/deviceAlerts';
import { mediaAccessError, mediaEnvironmentError } from '../utils/mediaAccess';
import './CommunityCalls.css';

function CallWindow({ call, userId, name, onClose }: { call: CommunityCall; userId: string; name: string; onClose: () => void }) {
  const navigate = useNavigate();
  const alertsEnabled = useDeviceAlerts(state => state.sound || state.desktop);
  const [accepted, setAccepted] = useState(call.callerId === userId);
  const [status, setStatus] = useState(call.callerId === userId ? 'Вызываем…' : call.mode === 'video' ? 'Входящий видеозвонок' : 'Входящий звонок');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [pending, setPending] = useState(false);
  const [ringing, setRinging] = useState(call.status === 'ringing' && call.recipientId === userId);
  const [reconnecting, setReconnecting] = useState(false);
  const remoteElement = useRef<HTMLVideoElement | null>(null);
  const localElement = useRef<HTMLVideoElement | null>(null);
  const remoteAudio = useRef<HTMLAudioElement | null>(null);
  const connection = useRef<RTCPeerConnection | null>(null);
  const localMedia = useRef<MediaStream | null>(null);
  const receivedMedia = useRef<MediaStream | null>(null);
  const queuedSignals = useRef<CallSignal[]>([]);
  const iceQueue = useRef<RTCIceCandidateInit[]>([]);
  const mounted = useRef(true);
  const close = useRef(onClose); close.current = onClose;
  const caller = call.callerId === userId;
  const started = useRef(false);
  const setupInProgress = useRef(false);
  const setupFailed = useRef(false);
  const processingSignals = useRef(false);

  useEffect(() => {
    if (!alertsEnabled || !ringing || pending || error) return;
    let active = true;
    let interval: ReturnType<typeof setInterval> | undefined;
    let closePopup: (() => void) | undefined;
    void deliverAlert(userId, {
      id: `call:${call.id}`,
      title: call.mode === 'video' ? 'Входящий видеозвонок' : 'Входящий аудиозвонок',
      href: `/community?chat=${encodeURIComponent(call.channelId)}`,
      call: true,
    }, navigate, () => active).then(result => {
      if (!active) { result?.close(); return; }
      closePopup = result?.close;
      if (result) interval = setInterval(() => {
        if (useDeviceAlerts.getState().sound) playAlertTone(true);
      }, 2400);
    });
    return () => {
      active = false;
      clearInterval(interval);
      closePopup?.();
    };
  }, [alertsEnabled, call.channelId, call.id, call.mode, error, navigate, pending, ringing, userId]);

  const finish = () => { void communityCallsApi.end(call.id).catch(() => {}); close.current(); };
  const processSignals = async () => {
    const pc = connection.current;
    if (!pc || processingSignals.current) return;
    processingSignals.current = true;
    try { while (queuedSignals.current.length && mounted.current) {
      const signal = queuedSignals.current.shift()!;
      if (signal.kind === 'ice') {
        const candidate = JSON.parse(signal.payload) as RTCIceCandidateInit;
        if (pc.remoteDescription) await pc.addIceCandidate(candidate); else iceQueue.current.push(candidate);
      } else {
        await pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
        if (signal.kind === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer());
          await communityCallsApi.signal(call.id, 'answer', pc.localDescription?.toJSON());
        }
        for (const candidate of iceQueue.current.splice(0)) await pc.addIceCandidate(candidate);
      }
    } } finally { processingSignals.current = false; }
  };
  const setup = async () => {
    if (setupInProgress.current || connection.current) return;
    setupInProgress.current = true;
    try {
      const unavailable = mediaEnvironmentError();
      if (unavailable) throw new Error(unavailable);
      const config = await communityCallsApi.config();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: call.mode === 'video' });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      localMedia.current = stream;
      const pc = new RTCPeerConnection(config); connection.current = pc;
      const incoming = new MediaStream(); receivedMedia.current = incoming;
      if (localElement.current) localElement.current.srcObject = stream;
      if (remoteElement.current) remoteElement.current.srcObject = incoming;
      if (remoteAudio.current) remoteAudio.current.srcObject = incoming;
      pc.ontrack = event => { incoming.addTrack(event.track); void remoteElement.current?.play().catch(() => setError('Нажмите воспроизведение для звука.')); void remoteAudio.current?.play().catch(() => setError('Нажмите воспроизведение для звука.')); };
      pc.onicecandidate = event => { if (event.candidate) void communityCallsApi.signal(call.id, 'ice', event.candidate.toJSON()).catch(() => { if (mounted.current) setError('Не удалось передать данные соединения.'); }); };
      pc.onconnectionstatechange = () => {
        if (!mounted.current) return;
        if (pc.connectionState === 'connected') { setStatus('Соединение установлено'); setError(''); }
        if (pc.connectionState === 'failed') { setStatus('Соединение не удалось'); setError('Сеть не пропускает звонок. Для связи через интернет настройте TURN-сервер.'); }
        if (pc.connectionState === 'disconnected') setStatus('Восстанавливаем соединение…');
      };
      stream.getTracks().forEach(track => pc.addTrack(track, stream));
      if (caller) {
        await pc.setLocalDescription(await pc.createOffer());
        await communityCallsApi.signal(call.id, 'offer', pc.localDescription?.toJSON());
      } else {
        await communityCallsApi.accept(call.id); setRinging(false); setAccepted(true); setStatus('Подключаемся…');
      }
      await processSignals();
    } catch (err) {
      setupFailed.current = true;
      localMedia.current?.getTracks().forEach(track => track.stop()); connection.current?.close(); connection.current = null;
      if (mounted.current) { setError(mediaAccessError(err)); setStatus('Звонок не начат'); }
      void communityCallsApi.end(call.id).catch(() => {});
    } finally { setupInProgress.current = false; }
  };
  const setupHandler = useRef(setup); setupHandler.current = setup;
  const signalHandler = useRef(processSignals); signalHandler.current = processSignals;
  useEffect(() => {
    mounted.current = true;
    // Defer setup to a microtask so StrictMode's discarded effect never opens media.
    void Promise.resolve().then(() => { if (mounted.current && caller && !started.current) { started.current = true; void setupHandler.current(); } });
    let after = 0; let polling = false;
    let interruptedAt: number | undefined;
    const requests = new AbortController();
    const poll = async () => {
      if (polling || !mounted.current || setupFailed.current) return; polling = true;
      let received = false;
      try {
        const state = await communityCallsApi.poll(call.id, after, requests.signal);
        if (!mounted.current) return;
        received = true;
        if (interruptedAt !== undefined) { interruptedAt = undefined; setReconnecting(false); }
        if (state.status !== 'ringing') setRinging(false);
        if (state.status === 'ended') { setStatus('Звонок завершён'); close.current(); return; }
        for (const signal of state.signals) { after = Math.max(after, signal.seq); queuedSignals.current.push(signal); }
        await signalHandler.current();
      } catch (err) {
        if (!mounted.current || requests.signal.aborted) return;
        const httpStatus = isAxiosError(err) ? err.response?.status : undefined;
        const retryable = !received && isAxiosError(err) && (!httpStatus || httpStatus === 408 || httpStatus === 429 || httpStatus >= 500);
        if (retryable) {
          interruptedAt ??= Date.now();
          if (Date.now() - interruptedAt < 30000) { setReconnecting(true); return; }
        } else if (httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
          close.current();
          return;
        }
        setupFailed.current = true;
        setReconnecting(false);
        setStatus('Соединение потеряно');
        setError('Не удалось восстановить звонок. Завершите его и позвоните снова.');
        connection.current?.close();
        localMedia.current?.getTracks().forEach(track => track.stop());
        void communityCallsApi.end(call.id).catch(() => {});
      }
      finally { polling = false; }
    };
    const interval = setInterval(() => void poll(), 1200);
    return () => { mounted.current = false; requests.abort(); clearInterval(interval); localMedia.current?.getTracks().forEach(track => track.stop()); connection.current?.close(); connection.current = null; };
  }, [call.id, caller]);
  return <DialogShell isOpen title={call.mode === 'video' ? 'Видеозвонок' : 'Аудиозвонок'} onClose={finish} className="cm-dialog cm-call-dialog"><div className="cm-call-body">
    <strong>{name}</strong><span className="cm-muted" role="status">{reconnecting ? 'Восстанавливаем связь с сервером…' : status}</span>
    {call.mode === 'audio' && <Huddle name={name} connected={status === 'Соединение установлено'} muted={muted} />}
    {call.mode === 'video' ? <div className="cm-call-video"><video ref={remoteElement} autoPlay playsInline controls aria-label="Видео собеседника" /><video ref={localElement} autoPlay muted playsInline aria-label="Ваше видео" className="cm-local-video" /></div> : <audio ref={remoteAudio} autoPlay controls aria-label="Звук собеседника" />}
    {error && <p className="cm-error" role="alert">{error}</p>}
    <div className="cm-call-controls">
      {!accepted && !error && <button type="button" className="cm-call-accept" aria-label="Принять звонок" disabled={pending} onClick={async () => { setPending(true); await setup(); setPending(false); }}><Phone size={22} /></button>}
      {accepted && <><button type="button" className="cm-icon" aria-label={muted ? 'Включить микрофон' : 'Выключить микрофон'} aria-pressed={muted} onClick={() => { localMedia.current?.getAudioTracks().forEach(track => { track.enabled = muted; }); setMuted(!muted); }}>{muted ? <MicOff size={21} /> : <Mic size={21} />}</button>{call.mode === 'video' && <button type="button" className="cm-icon" aria-label={cameraOff ? 'Включить камеру' : 'Выключить камеру'} aria-pressed={cameraOff} onClick={() => { localMedia.current?.getVideoTracks().forEach(track => { track.enabled = cameraOff; }); setCameraOff(!cameraOff); }}>{cameraOff ? <VideoOff size={22} /> : <Video size={22} />}</button>}</>}
      <button type="button" className="cm-call-end" aria-label={accepted ? 'Завершить звонок' : 'Отклонить звонок'} onClick={finish}><PhoneOff size={22} /></button>
    </div>
  </div></DialogShell>;
}

function CommunityCalls({ request, userId, onRequestHandled }: { request: { channelId: string; mode: 'audio' | 'video'; nonce: number } | null; userId: string; onRequestHandled: () => void }) {
  const [call, setCall] = useState<CommunityCall | null>(null);
  const [error, setError] = useState('');
  const { data: channels = [] } = useQuery({ queryKey: ['community', userId, 'channels'], queryFn: communityApi.getChannels, enabled: !!call, staleTime: 8000 });
  const handled = useRef<number | null>(null);
  const active = useRef<CommunityCall | null>(null); active.current = call;
  const suppressed = useRef<string | null>(null);
  useEffect(() => {
    let mounted = true; let busy = false;
    const poll = async () => {
      if (busy || active.current) return; busy = true;
      try { const current = await communityCallsApi.current(); if (mounted && current && current.id !== suppressed.current) setCall(current); } catch { /* Main community queries already expose server errors. */ } finally { busy = false; }
    };
    void poll(); const timer = setInterval(() => void poll(), 2500);
    return () => { mounted = false; clearInterval(timer); if (active.current) void communityCallsApi.end(active.current.id).catch(() => {}); };
  }, [userId]);
  useEffect(() => {
    if (!request || handled.current === request.nonce) return;
    handled.current = request.nonce;
    const unavailable = mediaEnvironmentError();
    if (unavailable) { setError(unavailable); onRequestHandled(); return; }
    if (active.current) { setError('Сначала завершите текущий звонок.'); onRequestHandled(); return; }
    void communityCallsApi.start(request.channelId, request.mode).then(setCall).catch(err => setError(isAxiosError(err) && typeof err.response?.data?.message === 'string' ? err.response.data.message : 'Не удалось начать звонок.')).finally(onRequestHandled);
  }, [request, onRequestHandled]);
  const channel = channels.find(item => item.id === call?.channelId);
  const name = channel?.members?.find(member => member.id !== userId)?.name || channel?.name || 'Собеседник';
  return <>{error && <div className="cm-call-error" role="alert">{error}<button type="button" className="cm-icon" aria-label="Закрыть сообщение" onClick={() => setError('')}><X size={17} /></button></div>}{call && userId && <CallWindow key={call.id} call={call} userId={userId} name={name} onClose={() => { suppressed.current = call.id; setCall(null); }} />}</>;
}

export function GlobalCommunityCalls() {
  const userId = useAuthStore(state => state.user?.id);
  const { request, clear } = useCommunityCallStore();
  useEffect(() => () => clear(), [userId, clear]);
  return userId ? <CommunityCalls key={userId} request={request} userId={userId} onRequestHandled={clear} /> : null;
}
