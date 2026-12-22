import { TableSkeleton } from '../components/LoadingSkeleton';
import { PillGlide } from '../components/PillGlide';
import { SearchExpand } from "../components/SearchExpand";
import { contentLayout } from '../utils/contentLayout';
import { PageToolbar } from '../components/PageToolbar';
import { RefreshCw as ActionRefreshCwIcon } from '../icons';
import { ActionButton } from '../components/ActionButton';
import { FilterBar } from '../components/FilterBar';
import { TableExportButton } from '../components/TableExportButton';
import { PageSummary } from '../components/PageSummary';
import { Plus } from '../icons';
import { useEffect, useMemo, useState } from 'react';
import { meetingsApi } from '../api/meetings';
import { departmentsApi } from '../api/departments';
import { usersApi } from '../api/users';
import { DialogShell } from '../components/DialogShell';
import { MeetingModal } from '../components/MeetingModal';
import type { Department, Meeting } from '../types';
import type { AssignableUser } from '../api/users';

export function MeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<AssignableUser[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'list' | 'tasks'>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<Meeting | null>(null);
  const [taskSearch, setTaskSearch] = useState('');
  const [taskStatus, setTaskStatus] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const statuses = ['Черновик', 'Утверждено', 'Отменено'];

  const load = () => {
    setLoading(true);
    setLoadError('');
    Promise.all([
      meetingsApi.getAll(),
      departmentsApi.getAll(),
      usersApi.getAssignable(),
    ]).then(([m, d, u]) => {
      setMeetings(m);
      setDepartments(d);
      setUsers(u);
      setLoading(false);
    }).catch(() => { setLoadError('Не удалось загрузить данные'); setLoading(false); });
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return meetings.filter((m) => {
      const matchesSearch = !search ||
        m.number?.toLowerCase().includes(search.toLowerCase()) ||
        m.subject?.toLowerCase().includes(search.toLowerCase()) ||
        m.place?.toLowerCase().includes(search.toLowerCase());
      const matchesDepartment = !departmentFilter || m.departmentId === departmentFilter;
      const matchesStatus = !statusFilter || m.status === statusFilter;
      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [meetings, search, departmentFilter, statusFilter]);

  const tasks = useMemo(() => meetings.flatMap((meeting) => (meeting.agenda || []).map((item, index) => ({
    meeting, index, title: String(item.title || 'Пункт без названия'),
    done: item.status === 'Выполнено',
  }))), [meetings]);
  const filteredTasks = tasks.filter((task) =>
    (!taskSearch || `${task.meeting.number} ${task.title}`.toLowerCase().includes(taskSearch.toLowerCase())) &&
    (!taskStatus || (taskStatus === 'done' ? task.done : !task.done)));
  const stats = { total: tasks.length, inWork: tasks.filter((t) => !t.done).length, done: tasks.filter((t) => t.done).length };

  const formatDate = (value?: string) => {
    if (!value) return '—';
    return new Date(value).toLocaleDateString('ru-RU');
  };

  return (
    <div {...contentLayout(tab === 'list' ? filtered.length : filteredTasks.length, 'table')}>
      {loadError && <div className="notice" role="alert">{loadError} <ActionButton icon={<ActionRefreshCwIcon size={18} />} className="btn btn-light" onClick={load}>Повторить</ActionButton></div>}
      <PageToolbar actions={<div className="actions"><TableExportButton name={tab === "list" ? "Протоколы" : "Задачи протоколов"} disabled={loading || !!loadError} sheets={tab === "list" ? [{ name: "Протоколы", columns: ["Номер", "Тема", "Дата", "Место", "Подразделение", "Статус"], rows: filtered.map(m => [m.number, m.subject, m.date, m.place, departments.find(d => d.id === m.departmentId)?.name, m.status]) }] : [{ name: "Задачи", columns: ["Протокол", "Дата", "Задача", "Статус"], rows: filteredTasks.map(t => [t.meeting.number, t.meeting.date, t.title, t.done ? "Выполнено" : "В работе"]) }]} /><ActionButton type="button" className="btn btn-primary meeting-create" onClick={() => setModalOpen(true)}><Plus size={16} /> Создать протокол</ActionButton></div>}><PillGlide className="tabs meeting-tabs" role="group" aria-label="Разделы совещаний">
        <button type="button" className={`tab${tab === 'list' ? ' active' : ''}`} aria-pressed={tab === 'list'} onClick={() => setTab('list')}>Протоколы</button>
        <button type="button" className={`tab${tab === 'tasks' ? ' active' : ''}`} aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}>Задачи по протоколам</button>
      </PillGlide></PageToolbar>
      {tab === 'list' && (
        <div className="meeting-view active">
          <div className="card">
            <FilterBar title="Фильтры протоколов" activeCount={[departmentFilter, statusFilter].filter(Boolean).length} onReset={() => { setSearch(''); setStatusFilter(''); setDepartmentFilter(''); }} search={<SearchExpand aria-label="Поиск: Номер, тема, место" placeholder="Номер, тема, место" value={search} onValueChange={setSearch} />}>
              <select aria-label="Подразделение" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
                <option value="">Все подразделения</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <select aria-label="Статус" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">Все статусы</option>
                {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </FilterBar>
            <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Таблица, прокручивается по горизонтали">
              <table>
                <thead>
                  <tr><th>№</th><th>Дата</th><th>Подразделение</th><th>Тема</th><th>Место</th><th>Председатель</th><th>Секретарь</th><th>Статус</th><th>Действия</th></tr>
                </thead>
                <tbody>
                  {loading ? (
                    <TableSkeleton columns={9} />
                  ) : filtered.length === 0 ? (
                    <tr><td colSpan={9}><div className="empty">{search || statusFilter || departmentFilter ? 'Протоколы не найдены' : 'Протоколов пока нет'}</div></td></tr>
                  ) : (
                    filtered.map((m) => {
                      const chair = users.find((u) => u.id === m.chairId);
                      const secretary = users.find((u) => u.id === m.secretaryId);
                      return (
                        <tr key={m.id}>
                          <td>{m.number}</td>
                          <td>{formatDate(m.date)}</td>
                          <td>{m.department?.name || '—'}</td>
                          <td>{m.subject}</td>
                          <td>{m.place}</td>
                          <td>{chair?.name || '—'}</td>
                          <td>{secretary?.name || '—'}</td>
                          <td><span className={`status ${m.status === 'Утверждено' ? 'status-green' : m.status === 'Отменено' ? 'status-red' : 'status-blue'}`}>{m.status}</span></td>
                          <td><button type="button" className="link" onClick={() => setSelected(m)}>Открыть</button></td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {tab === 'tasks' && (
        <div className="meeting-view active">
          <PageSummary label="Задачи протоколов" items={[
            { label: 'Всего задач', value: stats.total },
            { label: 'В работе', value: stats.inWork },
            { label: 'Выполнено', value: stats.done },
          ]} />
          <div className="card" style={{ marginTop: '17px' }}>
            <div className="toolbar">
              <SearchExpand aria-label="Поиск задач" placeholder="Протокол или пункт" value={taskSearch} onValueChange={setTaskSearch} />
              <select aria-label="Статус задачи" value={taskStatus} onChange={(e) => setTaskStatus(e.target.value)}>
                <option value="">Все статусы</option>
                <option value="open">В работе</option>
                <option value="done">Выполнено</option>
              </select>
            </div>
            <div className="table-wrap document-table" tabIndex={0} role="region" aria-label="Таблица, прокручивается по горизонтали">
              <table>
                <thead>
                  <tr><th>Протокол</th><th>Пункт</th><th>Статус</th><th>Действия</th></tr>
                </thead>
                <tbody>
                  {filteredTasks.map((task) => <tr key={`${task.meeting.id}-${task.index}`}><td>{task.meeting.number}</td><td>{task.title}</td><td><span className={`status ${task.done ? 'status-green' : 'status-blue'}`}>{task.done ? 'Выполнено' : 'В работе'}</span></td><td><button className="link" onClick={() => setSelected(task.meeting)}>Открыть протокол</button></td></tr>)}
                  {loading ? <TableSkeleton columns={4} /> : !filteredTasks.length && <tr><td colSpan={4}><div className="empty">{taskSearch || taskStatus ? 'Задачи не найдены' : 'Задач в протоколах пока нет'}</div></td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <DialogShell isOpen={!!selected} onClose={() => setSelected(null)} title="Протокол собрания" className="modal wide">
        {selected && <div className="modal-body"><h4>{selected.subject}</h4><div className="doc-grid"><div>Номер: {selected.number}</div><div>Дата: {formatDate(selected.date)}</div><div>Подразделение: {selected.department?.name || departments.find((d) => d.id === selected.departmentId)?.name || '—'}</div><div>Место: {selected.place || '—'}</div><div>Председатель: {users.find((u) => u.id === selected.chairId)?.name || '—'}</div><div>Секретарь: {users.find((u) => u.id === selected.secretaryId)?.name || '—'}</div><div>Статус: {selected.status}</div></div><h4>Участники</h4><p>{selected.participants.map((id) => users.find((u) => u.id === id)?.name || id).join(', ') || 'Не указаны'}</p><h4>Повестка</h4>{selected.agenda?.length ? <ol>{selected.agenda.map((item, i) => <li key={i}>{String(item.title || 'Пункт без названия')} · {String(item.status || 'В работе')}</li>)}</ol> : <p>Пункты повестки не добавлены</p>}</div>}
      </DialogShell>
      <MeetingModal isOpen={modalOpen} onClose={() => setModalOpen(false)} onSaved={load} />
    </div>
  );
}
