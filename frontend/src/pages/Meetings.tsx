import { useState } from 'react';

export function MeetingsPage() {
  const [tab, setTab] = useState<'list' | 'tasks'>('list');

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Протоколы собраний</h2>
          <p>Создание, хранение, контроль задач и печать протоколов</p>
        </div>
        <button type="button" className="btn btn-primary meeting-create">＋ Создать протокол</button>
      </div>
      <div className="tabs meeting-tabs">
        <button type="button" className={`tab${tab === 'list' ? ' active' : ''}`} onClick={() => setTab('list')}>Протоколы</button>
        <button type="button" className={`tab${tab === 'tasks' ? ' active' : ''}`} onClick={() => setTab('tasks')}>Задачи по протоколам</button>
      </div>
      {tab === 'list' && (
        <div className="meeting-view active">
          <div className="card">
            <div className="toolbar">
              <input placeholder="Номер, тема, место" />
              <select><option value="">Все филиалы</option></select>
              <select><option value="">Все статусы</option></select>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>№</th><th>Дата</th><th>Филиал</th><th>Тема</th><th>Место</th><th>Статус</th><th>Действия</th></tr>
                </thead>
                <tbody>
                  <tr><td colSpan={7}><div className="empty">Нет протоколов</div></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {tab === 'tasks' && (
        <div className="meeting-view active">
          <div className="grid stats">
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Всего задач</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">В работе</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Выполнено</div></div>
            <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Просрочено</div></div>
          </div>
          <div className="card" style={{ marginTop: '17px' }}>
            <div className="toolbar">
              <input placeholder="Протокол, пункт, ответственный" />
              <select><option value="">Все ответственные</option></select>
              <select>
                <option value="">Все статусы</option>
                <option value="open">В работе</option>
                <option value="done">Выполнено</option>
                <option value="overdue">Просрочено</option>
              </select>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Протокол</th><th>Пункт</th><th>Ответственный</th><th>Срок</th><th>Статус</th><th>Действия</th></tr>
                </thead>
                <tbody>
                  <tr><td colSpan={6}><div className="empty">Нет задач</div></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
