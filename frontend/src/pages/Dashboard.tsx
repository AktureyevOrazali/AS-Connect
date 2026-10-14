import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Mail, Clock, ArrowRight, Users, CalendarDays } from '../icons';
import { newsApi } from '../api/news';
import { globalTasksApi } from '../api/globalTasks';
import { documentsApi, type Document } from '../api/documents';
import { NewsModal } from '../components/NewsModal';
import { GlobalTaskModal } from '../components/GlobalTaskModal';
import { DocumentDetailModal } from '../components/DocumentDetailModal';
import { useAuthStore } from '../store/auth';
import { timesheetApi } from '../api/timesheet';
import { attendanceInsights, awaitingSignature, waitingDays, portalDate } from '../utils/analytics';
import { TableExportButton } from '../components/TableExportButton';
import { documentSheets } from '../utils/documentExport';

const money = (amount: number) => `${amount.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₸`;
const typeLabels: Record<string, string> = { LETTER: 'Служебное письмо', ADVANCE: 'Аванс', TRIP: 'Командировка', LEAVE: 'Заявление', HR_CHANGE: 'Кадровое изменение' };
const isOpen = (doc: Document) => !doc.rejected && !['Подписан', 'Завершено', 'Отклонено'].includes(doc.status);
const priorityClass: Record<string, string> = { Низкий: 'status-blue', Средний: 'status-yellow', Высокий: 'status-red', Критичный: 'status-red' };

export function DashboardPage() {
  const [params] = useSearchParams();
  const userId = useAuthStore(state => state.user?.id);
  const [newsOpen, setNewsOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [detailDoc, setDetailDoc] = useState<Document | null>(null);
  const news = useQuery({ queryKey: ['dashboard', userId, 'news'], queryFn: newsApi.getAll });
  const tasks = useQuery({ queryKey: ['dashboard', userId, 'tasks'], queryFn: globalTasksApi.getAll });
  const documents = useQuery({ queryKey: ['dashboard', userId, 'documents'], queryFn: () => documentsApi.getAll() });
  const docs = documents.data || [];
  useEffect(() => { const id = params.get('task'); if (id && tasks.data?.some(task => task.id === id)) document.getElementById('dashboard-tasks')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [params, tasks.data]);
  const openDocs = docs.filter(isOpen).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const now = new Date();
  const monthDocs = docs.filter(doc => {
    const date = new Date(doc.createdAt);
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  });
  const today = portalDate();
  const monthKey = today.slice(0, 7);
  const attendance = useQuery({ queryKey: ['dashboard-attendance', userId, monthKey], queryFn: () => timesheetApi.getAttendanceReport({ year: Number(monthKey.slice(0, 4)), month: Number(monthKey.slice(5, 7)) }), refetchInterval: 60000 });
  const source = useQuery({ queryKey: ['timesheet-source', userId], queryFn: timesheetApi.getDataStatus, refetchInterval: 60000 });
  const insights = attendanceInsights(attendance.data?.days || []);
  const queue = docs.filter(doc => awaitingSignature(doc) && doc.approverId === userId);
  const stale = docs.filter(doc => awaitingSignature(doc) && waitingDays(doc) >= 3);
  const ownDrafts = docs.filter(doc => doc.authorId === userId && ['Создано', 'Черновик', 'Отклонено'].includes(doc.status));
  const stats = [
    { label: 'На мою подпись', value: String(queue.length), icon: Mail, path: '/service-docs?scope=queue', hint: 'Назначены вам; требуют решения', pending: documents.isPending || documents.isError },
    { label: 'Ожидают более 3 дней', value: String(stale.length), icon: Clock, path: '/service-docs?scope=all&status=На подпись', hint: 'Время с отправки, а не с создания', pending: documents.isPending || documents.isError },
    { label: 'Незакрытых дней сегодня', value: String(insights.today.filter(day => day.status === 'in_progress').length), icon: Users, path: '/timesheet', hint: 'По проходам; день ещё продолжается', pending: attendance.isPending || attendance.isError },
    { label: 'Дней на проверку', value: String(insights.review.length), icon: CalendarDays, path: '/attendance-review', hint: 'Неполные проходы и критичные замечания за месяц', pending: attendance.isPending || attendance.isError },
  ];

  return <div className="dashboard-page">
    <div className="page-head"><div><h2>Панель управления</h2><p>Решения по документам, качество табеля и данные, требующие внимания.</p></div><TableExportButton disabled={documents.isPending || attendance.isPending} name={`Обзор-${today}`} sheets={[{ name: "Показатели", columns: ["Показатель", "Значение", "Пояснение"], rows: stats.map(stat => [stat.label, stat.pending ? "Данные недоступны" : Number(stat.value), stat.hint]) }, ...documentSheets(docs), { name: "Табель на проверку", columns: ["Сотрудник", "Дата", "Подразделение", "Замечания"], rows: insights.review.map(day => [day.personName, day.date, day.departmentName, day.flags.map(flag => flag.label).join("; ")]) }]} /></div>
    <div className="grid stats animate-scale-in">
      {stats.map(stat => <Link key={stat.path} to={stat.path} className="card stat dashboard-stat" aria-label={`${stat.label}: ${stat.pending ? 'данные недоступны' : stat.value}. ${stat.hint}`}>
        <div className="stat-top"><div className="stat-icon"><stat.icon size={20} /></div><ArrowRight size={18} aria-hidden="true" /></div>
        <div className="stat-value">{stat.pending ? '—' : stat.value}</div>
        <div className="stat-label">{stat.label}</div><span className="dashboard-stat-hint">{stat.hint}</span>
      </Link>)}
    </div>
    {documents.isError && <div className="dashboard-error" role="alert">Не удалось загрузить документы. <button className="btn btn-light" onClick={() => documents.refetch()}>Повторить загрузку</button></div>}
    <div className="dashboard-insight-grid"><section className="insight-callout"><b>{documents.isPending || documents.isError ? 'Состояние документов недоступно' : ownDrafts.length ? ownDrafts.length + ' ваших документов ещё не отправлены' : 'Ваши документы отправлены или завершены'}</b><p>Черновик виден в реестре, но подпись появляется после отправки назначенному руководителю.</p><Link to="/service-docs?scope=mine">Открыть мои документы →</Link></section><section className="insight-callout"><b>Свежесть табеля</b><p>{source.data?.latestDate ? 'Последний день с проходами: ' + new Date(source.data.latestDate).toLocaleDateString('ru-RU') : source.isPending ? 'Проверяем источник…' : source.isError ? 'Источник недоступен' : 'Проходы ещё не загружены'}{attendance.data && ' · За месяц: ' + insights.completed.length + ' закрытых рабочих дней'}</p><Link to="/timesheet">Проверить проходы и табель →</Link></section></div>
    {attendance.isError && <div className="dashboard-error" role="alert">Аналитика посещаемости недоступна. <button className="link" onClick={() => void attendance.refetch()}>Повторить</button></div>}
    <div className="grid dashboard-grid">
      <div className="card">
        <div className="card-head"><h3>Документы в работе <span className="dashboard-count">{documents.isPending || documents.isError ? '—' : openDocs.length}</span></h3><Link to="/service-docs" className="btn btn-light">Все документы <ArrowRight size={16} /></Link></div>
        <div className="dashboard-document-list" aria-busy={documents.isPending}>
          {documents.isPending ? <div className="empty" role="status">Загрузка документов…</div> : documents.isError ? <div className="empty">Документы временно недоступны</div> : openDocs.length === 0 ? <div className="dashboard-empty"><Mail size={28} aria-hidden="true" /><b>Нет документов в работе</b><p>Создайте письмо или заявление в разделе служебных документов.</p><Link to="/service-docs" className="btn btn-light">Перейти к документам</Link></div> : openDocs.slice(0, 5).map(doc => <button key={doc.id} className="dashboard-document" onClick={() => setDetailDoc(doc)}>
            <div><b>{doc.subject || (doc.number ? `${typeLabels[doc.type]} № ${doc.number}` : typeLabels[doc.type])}</b><span>{doc.department?.name || 'Без подразделения'} · {typeLabels[doc.type]}</span></div>
            <span className={`status ${['На подпись', 'На согласовании'].includes(doc.status) ? 'status-yellow' : 'status-blue'}`}>{doc.status}</span><ArrowRight size={16} aria-hidden="true" />
          </button>)}
        </div>
      </div>
      <div className="card"><div className="card-head"><h3>Быстрый переход</h3></div><div className="dashboard-shortcuts">
        <Link to="/timesheet"><Clock size={20} /><div><b>Табель рабочего времени</b><span>Посещаемость и часы работы</span></div><ArrowRight size={16} /></Link>
        <Link to="/people"><Users size={20} /><div><b>Сотрудники</b><span>Контакты и карточки сотрудников</span></div><ArrowRight size={16} /></Link>
        <Link to="/vacations"><CalendarDays size={20} /><div><b>График отпусков</b><span>Планирование отсутствий</span></div><ArrowRight size={16} /></Link>
      </div></div>
    </div>
    <div className="news-task-grid">
      <div className="card"><div className="card-head"><h3>Новости и мероприятия</h3><button type="button" className="btn btn-light" onClick={() => setNewsOpen(true)}><Plus size={16} /> Новость</button></div>
        <div className="card-body news-list" aria-busy={news.isPending}>
          {news.isPending ? <div className="empty" role="status">Загрузка новостей…</div> : news.isError ? <div className="dashboard-empty" role="alert"><b>Новости не загрузились</b><button className="btn btn-light" onClick={() => news.refetch()}>Повторить</button></div> : !news.data?.length ? <div className="dashboard-empty"><b>Пока нет новостей</b><p>Добавьте объявление или предстоящее мероприятие.</p></div> : news.data.slice(0, 4).map(item => <div className="news-item" key={item.id}>
            <div className="news-date"><b>{new Date(item.date).getDate().toString().padStart(2, '0')}</b><span>{new Date(item.date).toLocaleDateString('ru-RU', { month: 'short' }).replace('.', '')}</span></div><div><h4>{item.title}</h4><p>{item.text}</p></div>
          </div>)}
        </div>
      </div>
      <div className="card"><div className="card-head"><h3 id="dashboard-tasks">Задачи компании</h3><button type="button" className="btn btn-primary" onClick={() => setTaskOpen(true)}><Plus size={16} /> Задача</button></div>
        <div className="card-body task-list" aria-busy={tasks.isPending}>
          {tasks.isPending ? <div className="empty" role="status">Загрузка задач…</div> : tasks.isError ? <div className="dashboard-empty" role="alert"><b>Задачи не загрузились</b><button className="btn btn-light" onClick={() => tasks.refetch()}>Повторить</button></div> : !tasks.data?.length ? <div className="dashboard-empty"><b>Пока нет задач</b><p>Создайте задачу, укажите ответственных и срок.</p></div> : [...tasks.data].sort((a, b) => Number(b.id === params.get('task')) - Number(a.id === params.get('task')) || (a.dueDate || '9999').localeCompare(b.dueDate || '9999')).slice(0, 5).map(task => <div className={task.id === params.get('task') ? 'task-item task-focused' : 'task-item'} key={task.id}>
            <div className="task-top"><h4>{task.title}</h4><span className={`status ${priorityClass[task.priority] || 'status-blue'}`}>{task.priority}</span></div><p>{task.text}</p><div className="task-meta"><span className="status status-blue">{task.status}</span>{task.dueDate && <span className="status status-yellow">до {new Date(task.dueDate).toLocaleDateString('ru-RU')}</span>}<span>{task.owners}</span></div>
          </div>)}
        </div>
      </div>
    </div>
    <div className="card dashboard-month"><div><h3>Документы за {now.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</h3><p>Создано: {documents.isPending || documents.isError ? '—' : monthDocs.length} · Запрошенная сумма без отклонённых: {documents.isPending || documents.isError ? '—' : money(monthDocs.filter(doc => !doc.rejected && doc.status !== 'Отклонено').reduce((sum, doc) => sum + (doc.amount || 0), 0))}</p></div><Link to="/reports" className="btn btn-light">Сводные отчёты <ArrowRight size={16} /></Link></div>
    <NewsModal isOpen={newsOpen} onClose={() => setNewsOpen(false)} onSaved={() => { void news.refetch(); }} />
    <GlobalTaskModal isOpen={taskOpen} onClose={() => setTaskOpen(false)} onSaved={() => { void tasks.refetch(); }} />
    {detailDoc && <DocumentDetailModal document={docs.find(doc => doc.id === detailDoc.id) || detailDoc} isOpen onClose={() => setDetailDoc(null)} onSaved={() => { void documents.refetch(); }} />}
  </div>;
}
