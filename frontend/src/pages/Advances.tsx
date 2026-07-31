export function AdvancesPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Авансы</h2>
          <p>Филиальные или общие данные согласно роли</p>
        </div>
        <button type="button" className="btn btn-primary create-actions">＋ Создать</button>
      </div>
      <div className="tabs">
        <button type="button" className="tab">Все документы</button>
        <button type="button" className="tab">Письма</button>
        <button type="button" className="tab active">Авансы</button>
      </div>
      <div className="grid stats">
        <div className="card stat"><div className="stat-value">0 ₸</div><div className="stat-label">Выдано</div></div>
        <div className="card stat"><div className="stat-value">0 ₸</div><div className="stat-label">Остаток</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Заявок</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Просрочено</div></div>
      </div>
      <div className="card" style={{ marginTop: '17px' }}>
        <div className="toolbar">
          <input placeholder="Сотрудник, номер" />
          <select><option value="">Все статусы</option></select>
          <select><option value="">Все филиалы</option></select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Сотрудник</th><th>Филиал</th><th>Цель</th><th>Сумма</th><th>Использовано</th><th>Остаток</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={9}><div className="empty">Нет авансов</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
