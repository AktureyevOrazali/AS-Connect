import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PillGlide } from '../components/PillGlide';
import { SearchExpand } from "../components/SearchExpand";
import { EmojiReactions } from '../components/bencho/EmojiReactions';
import { LabelInput } from '../components/bencho/LabelInput';
import { MagnifyingDock } from '../components/bencho/MagnifyingDock';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { ArrowRight, ChevronLeft, MessageCircle, Plus, Settings, Trash2, Users } from '../icons';
import { Phone, Video, Megaphone, Sparkles, Info, FileText, ChevronRight } from '../icons';
import { DialogShell } from '../components/DialogShell';
import { EmployeeGroups, EmployeeName } from '../components/EmployeeDirectory';
import { useFeedback } from '../components/feedback';
import { CommunityComposer } from '../components/CommunityComposer';
import { CommunityMedia } from '../components/CommunityMedia';
import { useCommunityCallStore } from '../store/communityCall';
import { useAuthStore } from '../store/auth';
import { communityApi, type CommunityChannel, type CommunityContact, type CommunityMessage, type CreateMessageDto } from '../api/community';
import './Community.css';

function initials(name: string) { return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(); }
function messageDate(iso: string) { return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function errorMessage(err: unknown) { return isAxiosError(err) && typeof err.response?.data?.message === 'string' ? err.response.data.message : 'Не удалось выполнить действие. Попробуйте ещё раз.'; }
function channelName(channel: CommunityChannel, userId?: string) { return channel.type === 'CHAT' && channel.memberIds.length === 2 ? channel.members?.find(member => member.id !== userId)?.name || channel.name : channel.name; }
function channelPreview(channel: CommunityChannel) { const message = channel.messages?.[0]; return message?.text || (message ? message.type === 'VOICE' ? 'Голосовое сообщение' : 'Вложение' : ''); }
function channelTime(iso: string) { const date = new Date(iso); return date.toDateString() === new Date().toDateString() ? date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); }

function MessageBody({ message }: { message: CommunityMessage }) {
  return <div className="cm-message-body">
    {message.text && <p>{message.text}</p>}
    {message.type === 'STICKER' && <span className="cm-sticker">{message.contentUrl}</span>}
    {message.type === 'GIF' && message.contentUrl && <img className="cm-legacy-gif" src={message.contentUrl} alt="GIF" loading="lazy" />}
    {message.type === 'VOICE' && message.contentUrl && <CommunityMedia path={message.contentUrl} mimeType={message.mimeType || 'audio/webm'} name="Голосовое сообщение" />}
    {message.attachments.map(attachment => <CommunityMedia key={attachment.id} path={attachment.path} mimeType={attachment.mimeType} name={attachment.originalName} />)}
  </div>;
}

function MemberPicker({ selected, onChange, forChat = false }: { selected: string[]; onChange: (ids: string[]) => void; forChat?: boolean }) {
  const userId = useAuthStore(state => state.user?.id);
  const [search, setSearch] = useState('');
  const { data: people = [], isLoading, isError } = useQuery<CommunityContact[]>({ queryKey: ['community', userId, forChat ? 'chat-contacts' : 'directory'], queryFn: () => forChat ? communityApi.chatContacts() : communityApi.directory() });
  const visible = people.filter(person => person.id !== userId && person.name.toLocaleLowerCase('ru').includes(search.toLocaleLowerCase('ru')));
  return <>
    <SearchExpand fill aria-label="Поиск сотрудников" placeholder="Поиск сотрудников" value={search} onValueChange={setSearch} />
    <div className="cm-member-list">
      {isLoading ? <LoadingSkeleton rows={4} /> : isError ? <p className="cm-error" role="alert">Не удалось загрузить сотрудников.</p> : visible.length ? <EmployeeGroups items={visible}>{person => <div key={person.id} className="cm-member"><span className="cm-avatar">{initials(person.name)}</span><EmployeeName personId={person.personId || undefined} name={person.name} /><input type="checkbox" aria-label={person.name} checked={selected.includes(person.id)} onChange={event => onChange(event.target.checked ? [...selected, person.id] : selected.filter(id => id !== person.id))} /></div>}</EmployeeGroups> : <p className="cm-muted">Сотрудники не найдены</p>}
    </div>
    {selected.length > 0 && <span className="cm-selection-count">Выбрано: {selected.length}</span>}
  </>;
}

function ChatDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (channel: CommunityChannel) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return <DialogShell isOpen onClose={() => { if (!pending) onClose(); }} title="Новый чат" className="cm-dialog">
    <form className="cm-dialog-body" onSubmit={async event => {
      event.preventDefault(); setError(''); setPending(true);
      try { const channel = await communityApi.createChannel({ name: name.trim() || 'Личный чат', type: 'CHAT', memberIds: selected }); onCreated(channel); } catch (err) { setError(errorMessage(err)); } finally { setPending(false); }
    }}>
      {selected.length > 1 && <LabelInput label="Название группы" value={name} onChange={event => setName(event.target.value)} maxLength={100} required />}
      <MemberPicker selected={selected} onChange={setSelected} forChat />
      {error && <p className="cm-error" role="alert">{error}</p>}
      <button className="cm-primary" type="submit" disabled={!selected.length || pending}>{pending ? 'Создаём…' : selected.length > 1 ? 'Создать группу' : 'Открыть чат'}<ArrowRight size={17} /></button>
    </form>
  </DialogShell>;
}

function PublishersDialog({ channel, onClose, onSaved }: { channel: CommunityChannel; onClose: () => void; onSaved: () => void }) {
  const [selected, setSelected] = useState(channel.publisherIds);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return <DialogShell isOpen title="Авторы канала" onClose={() => { if (!pending) onClose(); }} className="cm-dialog"><div className="cm-dialog-body">
    <MemberPicker selected={selected} onChange={setSelected} />
    {error && <p className="cm-error" role="alert">{error}</p>}
    <button type="button" className="cm-primary" disabled={pending} onClick={async () => { setPending(true); setError(''); try { await communityApi.updatePublishers(channel.id, selected); onSaved(); } catch (err) { setError(errorMessage(err)); } finally { setPending(false); } }}>{pending ? 'Сохраняем…' : 'Сохранить'}</button>
  </div></DialogShell>;
}

function Newcomers() {
  const userId = useAuthStore(state => state.user?.id);
  const { data: people = [], isLoading, isError, refetch } = useQuery({ queryKey: ['community', userId, 'newcomers'], queryFn: communityApi.newcomers, staleTime: 60000, refetchInterval: 60000 });
  return <>
    {isLoading ? <LoadingSkeleton rows={3} /> : isError ? <div className="cm-empty"><span>Не удалось загрузить сотрудников</span><button type="button" onClick={() => void refetch()}>Повторить</button></div> : people.length ? <div className="cm-newcomer-list">{people.map(person => <article className="cm-newcomer" key={person.id}><div className="cm-newcomer-head"><span className="cm-avatar">{initials(person.name)}</span><EmployeeName personId={person.personId} name={person.name} /></div>{person.position && <p>{person.position}</p>}{person.department && <small>{person.department}</small>}<time dateTime={person.createdAt}>В команде с {new Date(person.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</time></article>)}</div> : <p className="cm-muted">Новых сотрудников пока нет</p>}
  </>;
}

export function CommunityPage() {
  const { confirm } = useFeedback();
  const user = useAuthStore(state => state.user);
  const queryClient = useQueryClient();
  const baseKey = ['community', user?.id];
  const [params] = useSearchParams();
  const { key: navigationKey } = useLocation();
  const linkedChatId = params.get('chat');
  const [selectedId, setSelectedId] = useState<string | null>(linkedChatId);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'chats' | 'news'>('all');
  const [infoTab, setInfoTab] = useState<'overview' | 'members' | 'files'>('overview');
  const [seen, setSeen] = useState<Record<string, string>>(() => {
    try { const value: unknown = JSON.parse(localStorage.getItem(`as-connect-seen:${user?.id}`) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {}; } catch { return {}; }
  });
  const [chatDialog, setChatDialog] = useState(false);
  const [newcomersDialog, setNewcomersDialog] = useState(false);
  const [publishersDialog, setPublishersDialog] = useState(false);
  const [commentPost, setCommentPost] = useState<CommunityMessage | null>(null);
  const [mobileConversation, setMobileConversation] = useState(Boolean(linkedChatId));
  const [reading, setReading] = useState(true);
  const [pageVisible, setPageVisible] = useState(document.visibilityState === 'visible');
  const [error, setError] = useState('');
  const startCall = useCommunityCallStore(state => state.start);
  const scroll = useRef<HTMLDivElement>(null);
  const commentsScroll = useRef<HTMLDivElement>(null);
  const commentsNearBottom = useRef(true);
  const previousCommentPost = useRef<string | undefined>(undefined);
  const nearBottom = useRef(true);
  const lastMessage = useRef<string | undefined>(undefined);
  const previousChannel = useRef<string | undefined>(undefined);
  const olderHeight = useRef<number | null>(null);
  const { data: channels = [], isLoading: channelsLoading, isError: channelsError } = useQuery({ queryKey: [...baseKey, 'channels'], queryFn: communityApi.getChannels, refetchInterval: 8000 });
  const channel = channels.find(item => item.id === selectedId) || channels.find(item => item.isNews && !item.allowedRoles.length) || channels[0];
  const visibleChannels = channels.filter(item => (filter === 'all' || (filter === 'news' ? item.isNews : !item.isNews)) && channelName(item, user?.id).toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')))
    .sort((a, b) => Number(b.isNews && !b.allowedRoles.length) - Number(a.isNews && !a.allowedRoles.length) || new Date(b.messages?.[0]?.createdAt || b.updatedAt).getTime() - new Date(a.messages?.[0]?.createdAt || a.updatedAt).getTime());
  const { data, isLoading: messagesLoading, isError: messagesError, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: [...baseKey, 'messages', channel?.id], initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => communityApi.getMessages(channel!.id, pageParam), enabled: !!channel,
    getNextPageParam: page => page.length === 50 ? page[0].id : undefined,
    refetchInterval: 4000,
  });
  const messages = data ? [...data.pages].reverse().flat() : [];
  const newestId = messages.at(-1)?.id;
  const newestAt = messages.at(-1)?.createdAt;
  useEffect(() => {
    if (!linkedChatId) return;
    setSelectedId(linkedChatId);
    setMobileConversation(true);
    nearBottom.current = true;
    previousChannel.current = undefined;
    olderHeight.current = null;
  }, [linkedChatId, navigationKey]);
  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    setSeen(previous => {
      const next = { ...previous }; let changed = false;
      for (const item of channels) {
        const latest = item.messages?.[0]?.createdAt;
        // Establish a device-local baseline without claiming old history is unread.
        if (latest && !next[item.id]) { next[item.id] = latest; changed = true; }
      }
      if (channel && newestAt && reading && (mobileConversation || window.matchMedia('(min-width: 1001px)').matches) && pageVisible && (!next[channel.id] || newestAt > next[channel.id])) { next[channel.id] = newestAt; changed = true; }
      if (!changed) return previous;
      try { localStorage.setItem(`as-connect-seen:${user?.id}`, JSON.stringify(next)); } catch { /* The indicator still works in memory when storage is unavailable. */ }
      return next;
    });
  }, [channels, channel, newestAt, mobileConversation, user?.id, reading, pageVisible]);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    if (olderHeight.current !== null) { element.scrollTop += element.scrollHeight - olderHeight.current; olderHeight.current = null; }
    else if (previousChannel.current !== channel?.id || (lastMessage.current !== newestId && nearBottom.current)) element.scrollTop = element.scrollHeight;
    previousChannel.current = channel?.id; lastMessage.current = newestId;
  }, [channel?.id, channel?.isNews, newestId, data]);
  useEffect(() => { setError(''); setCommentPost(null); setInfoTab('overview'); }, [channel?.id]);
  const refresh = async () => { await Promise.all(['channels', 'messages', 'comments'].map(key => queryClient.invalidateQueries({ queryKey: [...baseKey, key] }))); };
  const send = async (dto: CreateMessageDto, parentId?: string) => { await communityApi.sendMessage(channel!.id, { ...dto, ...(parentId ? { parentId } : {}) }); await refresh(); };
  const react = async (message: CommunityMessage, emoji: string) => { try { await communityApi.toggleReaction(message.id, emoji); await refresh(); } catch (err) { setError(errorMessage(err)); } };
  const deleteMessage = async (message: CommunityMessage) => { if (!await confirm(message.parentId ? 'Удалить комментарий?' : channel?.isNews ? 'Удалить публикацию и её комментарии?' : 'Удалить сообщение?', { confirmLabel: 'Удалить' })) return; try { await communityApi.deleteMessage(message.id); await refresh(); } catch (err) { setError(errorMessage(err)); } };
  const { data: comments = [], isLoading: commentsLoading, isError: commentsError } = useQuery({ queryKey: [...baseKey, 'comments', commentPost?.id], queryFn: () => communityApi.getComments(commentPost!.id), enabled: !!commentPost, refetchInterval: 4000 });
  const lastCommentId = comments.at(-1)?.id;
  useLayoutEffect(() => {
    const element = commentsScroll.current;
    if (element && (previousCommentPost.current !== commentPost?.id || commentsNearBottom.current)) {
      element.scrollTop = element.scrollHeight;
      commentsNearBottom.current = true;
    }
    previousCommentPost.current = commentPost?.id;
  }, [commentPost?.id, lastCommentId]);
  const renderMessage = (message: CommunityMessage, isPost = false, isComment = false) => {
    const own = message.authorId === user?.id;
    const canDelete = own || (channel?.isNews && user?.permissions?.includes('community:manage'));
    return <article key={message.id} data-message-id={message.id} tabIndex={-1} className={`cm-bubble${own ? ' cm-own' : ''}${isPost ? ' cm-broadcast-message' : ''}${isComment ? ' cm-comment-message' : ''}`}>
      <header className="cm-message-head"><span className="cm-avatar">{initials(message.author.name)}</span><div><strong><EmployeeName personId={message.author.personId} name={message.author.name} />{own && <span className="cm-own-label">Вы</span>}</strong><time dateTime={message.createdAt}>{messageDate(message.createdAt)}</time></div>{canDelete && <button type="button" className="cm-icon cm-delete" aria-label={isPost ? 'Удалить публикацию' : isComment ? 'Удалить комментарий' : 'Удалить сообщение'} title={isPost ? 'Удалить публикацию' : isComment ? 'Удалить комментарий' : 'Удалить сообщение'} onClick={() => void deleteMessage(message)}><Trash2 size={15} /></button>}</header>
      <MessageBody message={message} />
      <div className="cm-message-actions">
        <EmojiReactions reactions={message.reactions} userId={user?.id} onReact={emoji => react(message, emoji)} />
        {isPost && <button type="button" className="cm-comments-button" aria-label={`Комментарии ${message._count.replies}`} title="Комментарии" onClick={() => setCommentPost(message)}><MessageCircle size={16} /><span>{message._count.replies || ''}</span></button>}
      </div>
    </article>;
  };
  const selectChannel = (id: string) => { setSelectedId(id); setMobileConversation(true); setReading(true); nearBottom.current = true; previousChannel.current = undefined; olderHeight.current = null; };
  const attachments = messages.flatMap(message => message.attachments.map(attachment => ({ ...attachment, messageId: message.id })));
  const channelInfo = <>
    <div className="cm-info-profile"><span className="cm-channel-avatar">{channel?.isNews ? <Megaphone size={25} /> : <Users size={25} />}</span><strong>{channel ? channelName(channel, user?.id) : 'Комьюнити'}</strong><small>{channel?.isNews ? 'Корпоративный канал' : 'Общение команды'}</small></div>
    <PillGlide className="segmented-glide" role="group" aria-label="Информация о чате">{([{ id: 'overview', label: 'Коллеги' }, { id: 'members', label: 'Участники' }, { id: 'files', label: 'Файлы' }] as const).map(tab => <button key={tab.id} type="button" aria-pressed={infoTab === tab.id} onClick={() => setInfoTab(tab.id)}>{tab.label}</button>)}</PillGlide>
    {infoTab === 'overview' ? <>
      <div className="cm-info-section-title"><Sparkles size={16} /><h3>Новые сотрудники</h3></div><Newcomers />
    </> : infoTab === 'members' ? <div className="cm-info-members">{channel?.isNews ? <p className="cm-muted">{channel.allowedRoles.length ? 'Канал доступен сотрудникам выбранных ролей.' : 'Канал доступен всем сотрудникам компании.'}</p> : channel?.members.length ? channel.members.map(member => <div className="cm-info-member" key={member.id}><span className="cm-avatar">{initials(member.name)}</span><span>{member.name}{member.id === user?.id && <small>Вы</small>}</span></div>) : <p className="cm-muted">Список участников недоступен.</p>}</div> : <div className="cm-info-files">{messagesLoading ? <LoadingSkeleton rows={4} /> : messagesError ? <p className="cm-muted">Не удалось загрузить вложения.</p> : attachments.length ? [...attachments].reverse().map(file => <button type="button" className="cm-info-file" key={file.id} onClick={() => { setNewcomersDialog(false); requestAnimationFrame(() => { const element = scroll.current?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(file.messageId)}"]`); element?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); element?.focus({ preventScroll: true }); }); }}><FileText size={20} /><span>{file.originalName}<small>{file.size ? `${Math.max(1, Math.round(file.size / 1024))} КБ · ` : ''}Перейти к сообщению</small></span><ChevronRight size={15} /></button>) : <p className="cm-muted">В загруженных сообщениях нет файлов</p>}{hasNextPage && <button type="button" className="cm-load-more" disabled={isFetchingNextPage} onClick={() => { olderHeight.current = scroll.current?.scrollHeight ?? null; void fetchNextPage(); }}>{isFetchingNextPage ? 'Загрузка…' : 'Загрузить более ранние сообщения'}</button>}</div>}
  </>;
  return <div className={`cm-page${mobileConversation ? ' cm-conversation-open' : ''}`}>
    <aside className="cm-sidebar" aria-label="Новости и чаты">
      <div className="cm-sidebar-head"><h2>Чаты</h2><button type="button" data-tour="new-chat" className="cm-icon cm-create-chat" title="Новый чат" aria-label="Новый чат" onClick={() => setChatDialog(true)}><Plus size={21} /></button></div>
      <div className="cm-sidebar-controls">
        <SearchExpand fill aria-label="Поиск чатов" placeholder="Поиск чатов" value={search} onValueChange={setSearch} />
        <PillGlide className="segmented-glide" role="group" aria-label="Фильтр чатов">{([{ id: 'all', label: 'Все' }, { id: 'chats', label: 'Чаты' }, { id: 'news', label: 'Каналы' }] as const).map(tab => <button type="button" key={tab.id} aria-pressed={filter === tab.id} onClick={() => setFilter(tab.id)}>{tab.label}</button>)}</PillGlide>
      </div>
      <div className="cm-channel-list">
        {channelsLoading ? <LoadingSkeleton rows={4} /> : channelsError ? <p className="cm-error" role="alert">Не удалось загрузить чаты.</p> : visibleChannels.length ? visibleChannels.map(item => {
          const latest = item.messages?.[0]?.createdAt;
          const unread = !!latest && !!seen[item.id] && latest > seen[item.id];
          return <button type="button" key={item.id} aria-pressed={channel?.id === item.id} className={`cm-channel${channel?.id === item.id ? ' cm-selected' : ''}${unread ? ' cm-unread' : ''}`} onClick={() => selectChannel(item.id)}><span className={`cm-channel-avatar${item.isNews ? ' cm-news-avatar' : ''}`}>{item.isNews ? <Megaphone size={20} /> : item.memberIds.length > 2 || item.type !== 'CHAT' ? <Users size={20} /> : initials(channelName(item, user?.id))}</span><span className="cm-channel-content"><span className="cm-channel-top"><strong>{channelName(item, user?.id)}</strong>{latest && <time dateTime={latest}>{channelTime(latest)}</time>}</span><span className="cm-channel-bottom"><small>{channelPreview(item)}</small>{unread && <span className="cm-unread-dot" role="img" aria-label="Новые сообщения на этом устройстве" title="Новые сообщения с последнего просмотра на этом устройстве" />}</span></span></button>;
        }) : <div className="cm-no-chats"><MessageCircle size={24} /><span>{search ? 'Ничего не найдено' : filter === 'news' ? 'Нет доступных каналов' : 'Ваши чаты появятся здесь'}</span>{!search && filter !== 'news' && <button type="button" onClick={() => setChatDialog(true)}>Начать чат</button>}</div>}
      </div>
      <div className="cm-sidebar-footer"><MagnifyingDock /></div>
    </aside>
    <section className={`cm-conversation${channel?.isNews ? ' cm-news-conversation' : ''}`} aria-label={channel ? channelName(channel, user?.id) : 'Сообщения'}>
      <header className="cm-conversation-head">
        <button type="button" className="cm-icon cm-mobile-back" aria-label="Назад к чатам" onClick={() => setMobileConversation(false)}><ChevronLeft size={21} /></button>
        <span className="cm-channel-avatar">{channel?.isNews ? <Megaphone size={21} /> : <MessageCircle size={21} />}</span>
        <div><h1>{channel ? channelName(channel, user?.id) : 'Комьюнити'}</h1><span>{channel?.isNews ? 'Канал' : channel?.type === 'CHAT' ? `Участники: ${channel.memberIds.length}` : 'Общий чат'}</span></div>
        <div className="cm-header-actions"><button type="button" className="cm-icon cm-newcomers-toggle" aria-label="Информация о чате" onClick={() => setNewcomersDialog(true)}><Info size={20} /></button>{channel?.type === 'CHAT' && channel.memberIds.length === 2 && <><button type="button" className="cm-icon" aria-label="Аудиозвонок" onClick={() => startCall(channel.id, 'audio')}><Phone size={19} /></button><button type="button" className="cm-icon" aria-label="Видеозвонок" onClick={() => startCall(channel.id, 'video')}><Video size={20} /></button></>}{channel?.isNews && ['ADMIN', 'DIRECTOR', 'DEPUTY'].includes(user?.role || '') && <button type="button" className="cm-icon" aria-label="Авторы канала" onClick={() => setPublishersDialog(true)}><Settings size={19} /></button>}</div>
      </header>
      {error && <p className="cm-error" role="alert">{error}</p>}
      <div ref={scroll} className="cm-message-scroll cm-chat" tabIndex={0} role="region" aria-label="История сообщений" onScroll={event => { const element = event.currentTarget; nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100; setReading(nearBottom.current); }}>
        {hasNextPage && <button type="button" className="cm-load-more" disabled={isFetchingNextPage} onClick={() => { olderHeight.current = scroll.current?.scrollHeight ?? null; void fetchNextPage(); }}>{isFetchingNextPage ? 'Загрузка…' : 'Ранние сообщения'}</button>}
        {!channel && !channelsLoading ? <div className="cm-empty" role={channelsError ? 'alert' : 'status'}><MessageCircle size={32} /><strong>{channelsError ? 'Не удалось загрузить чаты' : 'Чатов пока нет'}</strong></div>
          : channelsLoading || messagesLoading ? <LoadingSkeleton variant="chat" rows={5} label="Загрузка сообщений" /> : messagesError ? <div className="cm-empty" role="alert"><strong>Не удалось загрузить сообщения</strong><button type="button" onClick={() => void refresh()}>Повторить</button></div> : messages.length ? <div className="cm-message-list">{messages.map((message, index) => <Fragment key={message.id}>{(!index || new Date(messages[index - 1].createdAt).toDateString() !== new Date(message.createdAt).toDateString()) && <time className="cm-day-divider" dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</time>}{renderMessage(message, channel?.isNews)}</Fragment>)}</div> : <div className="cm-empty">{channel?.isNews ? <Megaphone size={32} /> : <MessageCircle size={32} />}<strong>{channel?.isNews ? 'В этом канале пока нет рассылок' : 'Сообщений пока нет'}</strong></div>}
      </div>
      {channel && (!channel.isNews || channel.canPublish) ? <CommunityComposer key={channel.id} placeholder={channel.isNews ? 'Написать в канал…' : 'Написать сообщение…'} onSend={dto => send(dto)} /> : channel && <div className="cm-readonly"><Megaphone size={16} />Рассылки публикуют руководители и авторы канала</div>}
    </section>
    {newcomersDialog && <DialogShell isOpen onClose={() => setNewcomersDialog(false)} title="Информация о чате" className="cm-dialog cm-info-dialog"><div className="cm-welcome-dialog-body">{channelInfo}</div></DialogShell>}
    {chatDialog && <ChatDialog onClose={() => setChatDialog(false)} onCreated={created => { void refresh(); selectChannel(created.id); setChatDialog(false); }} />}
    {publishersDialog && channel && <PublishersDialog channel={channel} onClose={() => setPublishersDialog(false)} onSaved={() => { void refresh(); setPublishersDialog(false); }} />}
    {commentPost && <DialogShell isOpen onClose={() => setCommentPost(null)} title={<h3>Комментарии{!commentsLoading && !commentsError && <span className="cm-comment-count">{comments.length}</span>}</h3>} className="cm-dialog cm-comments-dialog">
      <details className="cm-comment-context"><summary><strong>{commentPost.author.name}</strong><span>{commentPost.text || 'Вложение'}</span></summary><MessageBody message={commentPost} /></details>
      {error && <p className="cm-error" role="alert">{error}</p>}
      <div ref={commentsScroll} className="cm-comments-scroll" role="region" aria-label="Комментарии к публикации" tabIndex={0} onScroll={event => { const element = event.currentTarget; commentsNearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80; }}>
        {commentsLoading ? <LoadingSkeleton variant="chat" rows={3} label="Загрузка комментариев" /> : commentsError ? <div className="cm-empty" role="alert"><span>Не удалось загрузить комментарии</span><button type="button" onClick={() => void refresh()}>Повторить</button></div> : comments.length ? comments.map(message => renderMessage(message, false, true)) : <div className="cm-empty"><MessageCircle size={26} /><span>Пока нет комментариев</span></div>}
      </div>
      <CommunityComposer key={commentPost.id} placeholder="Написать комментарий…" onSend={dto => send(dto, commentPost.id)} />
    </DialogShell>}
  </div>;
}
