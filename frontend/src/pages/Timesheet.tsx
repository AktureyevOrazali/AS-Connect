export function TimesheetPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Табель рабочего времени</h2>
          <p>Учет прихода, ухода, перерывов и отработанных часов по сотрудникам</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-light">CSV</button>
          <button type="button" className="btn btn-light">Заполнить месяц</button>
          <button type="button" className="btn btn-success">Загрузить из СКУД</button>
          <button type="button" className="btn btn-primary">Настройки</button>
        </div>
      </div>
      <div className="grid stats">
        <div className="card stat">
          <div className="stat-top"><div className="stat-icon">👤</div><span className="status status-blue">Сотрудников</span></div>
          <div className="stat-value">0</div><div className="stat-label">В выборке</div>
        </div>
        <div className="card stat">
          <div className="stat-top"><div className="stat-icon">📅</div><span className="status status-green">Рабочих дней</span></div>
          <div className="stat-value">0</div><div className="stat-label">В текущем месяце</div>
        </div>
        <div className="card stat">
          <div className="stat-top"><div className="stat-icon">⏰</div><span className="status status-yellow">Среднее время</span></div>
          <div className="stat-value">0</div><div className="stat-label">Часов за день</div>
        </div>
        <div className="card stat">
          <div className="stat-top"><div className="stat-icon">📝</div><span className="status status-blue">Записей</span></div>
          <div className="stat-value">0</div><div className="stat-label">Отметок</div>
        </div>
      </div>
      <div className="card" style={{ marginTop: '17px' }}>
        <div className="toolbar">
          <select><option>Январь</option><option>Февраль</option><option>Март</option><option>Апрель</option><option>Май</option><option>Июнь</option><option selected>Июль</option><option>Август</option><option>Сентябрь</option><option>Октябрь</option><option>Ноябрь</option><option>Декабрь</option></select>
          <select><option>2025</option><option selected>2026</option><option>2027</option></select>
          <select><option value="">Все филиалы</option></select>
          <select><option value="">Все сотрудники</option></select>
          <input placeholder="Поиск по ФИО или должности" />
          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-success btn-sm">Отметить приход</button>
            <button type="button" className="btn btn-light btn-sm">Отметить уход</button>
            <button type="button" className="btn btn-light btn-sm">Добавить перерыв</button>
          </div>
        </div>
        <div className="empty">Табель пуст</div>
      </div>
    </div>
  );
}
