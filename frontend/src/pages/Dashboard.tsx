import { useAuthStore } from '../store/auth';

export function DashboardPage() {
  const { user } = useAuthStore();

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Панель управления</h2>
          <p>{user?.role ? `Доступ: ${user.role}` : 'Внутренний портал компании'}</p>
        </div>
        <div className="actions create-actions">
          <button type="button" className="btn btn-primary">
            ＋ Письмо
          </button>
          <button type="button" className="btn btn-success">
            ＋ Аванс
          </button>
        </div>
      </div>

      <div className="grid stats">
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">✉</div>
            <span className="status status-blue">Документы</span>
          </div>
          <div className="stat-value">0</div>
          <div className="stat-label">Служебных писем</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">₸</div>
            <span className="status status-yellow">Открытые</span>
          </div>
          <div className="stat-value">0 ₸</div>
          <div className="stat-label">Остаток по авансам</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">✈</div>
            <span className="status status-green">Расходы</span>
          </div>
          <div className="stat-value">0 ₸</div>
          <div className="stat-label">Командировки</div>
        </div>
        <div className="card stat">
          <div className="stat-top">
            <div className="stat-icon">◷</div>
            <span className="status status-blue">Кадры</span>
          </div>
          <div className="stat-value">0</div>
          <div className="stat-label">Заявлений в работе</div>
        </div>
      </div>

      <div className="news-task-grid">
        <div className="card">
          <div className="card-head">
            <h3>Новости и предстоящие мероприятия</h3>
            <button type="button" className="btn btn-primary btn-sm">
              ＋ Добавить
            </button>
          </div>
          <div className="card-body news-list">
            <div className="empty">Нет новостей</div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Глобальные задачи компании</h3>
            <button type="button" className="btn btn-primary btn-sm">
              ＋ Добавить
            </button>
          </div>
          <div className="card-body task-list">
            <div className="empty">Нет задач</div>
          </div>
        </div>
      </div>

      <div className="grid dashboard-grid">
        <div className="card">
          <div className="card-head">
            <h3>Документы, требующие действий</h3>
            <button type="button" className="btn btn-light btn-sm">
              Открыть
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Документ</th>
                  <th>Филиал</th>
                  <th>Раздел</th>
                  <th>Сумма</th>
                  <th>Статус</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={6}>
                    <div className="empty">Нет документов</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Сводка месяца</h3>
            <button type="button" className="btn btn-light btn-sm">
              Отчеты
            </button>
          </div>
          <div className="card-body">
            <div className="kpi-line">
              <span>Расходы</span>
              <b>0 ₸</b>
            </div>
            <div className="progress">
              <span style={{ width: '0%' }} />
            </div>
          </div>
        </div>
      </div>

      <div className="grid dashboard-grid">
        <div className="card">
          <div className="card-head">
            <h3>Последние действия</h3>
            <button type="button" className="btn btn-light btn-sm">
              Весь журнал
            </button>
          </div>
          <div className="card-body timeline">
            <div className="empty">Нет действий</div>
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Область доступа</h3>
          </div>
          <div className="card-body">
            <p>
              <b>Пользователь:</b> {user?.name || '—'}
            </p>
            <p>
              <b>Роль:</b> {user?.role || '—'}
            </p>
            <p>
              <b>Email:</b> {user?.email || '—'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
