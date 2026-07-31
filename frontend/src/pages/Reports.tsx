export function ReportsPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Сводные отчеты</h2>
          <p>Расходы по филиалам, сотрудникам, номенклатуре и организациям</p>
        </div>
        <div className="actions">
          <button type="button" className="btn btn-light">CSV</button>
          <button type="button" className="btn btn-primary">Сформировать</button>
        </div>
      </div>
      <div className="card">
        <div className="toolbar">
          <div className="tabs" style={{ margin: 0 }}>
            <button type="button" className="tab">Неделя</button>
            <button type="button" className="tab active">Месяц</button>
            <button type="button" className="tab">Произвольный период</button>
          </div>
          <select><option value="1">Январь</option><option value="2">Февраль</option><option value="3">Март</option><option value="4">Апрель</option><option value="5">Май</option><option value="6">Июнь</option><option value="7" selected>Июль</option><option value="8">Август</option><option value="9">Сентябрь</option><option value="10">Октябрь</option><option value="11">Ноябрь</option><option value="12">Декабрь</option></select>
          <select><option>2025</option><option selected>2026</option><option>2027</option></select>
          <select><option value="">Все организации</option></select>
          <select><option value="">Все филиалы</option></select>
          <select><option value="">Все подразделения</option></select>
          <select><option value="">Все сотрудники</option></select>
          <select><option value="">Все виды номенклатуры</option></select>
          <select>
            <option value="">Все финансовые разделы</option>
            <option value="letters">Служебные письма</option>
            <option value="advances">Авансы</option>
            <option value="trips">Командировки</option>
          </select>
        </div>
      </div>
      <div className="grid stats" style={{ marginTop: '17px' }}>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Документов</div></div>
        <div className="card stat"><div className="stat-value">0 ₸</div><div className="stat-label">Расходы</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">Завершено</div></div>
        <div className="card stat"><div className="stat-value">0</div><div className="stat-label">В работе</div></div>
      </div>
      <div className="grid report-grid">
        <div className="card report-card"><h4>Расходы по филиалам</h4><p>Сумма расходов каждого филиала</p><div className="bar-chart" /></div>
        <div className="card report-card"><h4>Состав расходов</h4><p>Распределение по видам номенклатуры</p><div className="expense-list" /></div>
      </div>
      <div className="grid report-grid">
        <div className="card report-card"><h4>Расходы по организациям</h4><p>Сумма расходов по юридическим лицам</p><div className="bar-chart" /></div>
      </div>
      <details className="report-details">
        <summary>Показать детальную сводку документов</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Раздел</th><th>Организация</th><th>Филиал</th><th>Документ</th><th>Дата</th><th>Вид расхода</th><th>Сумма</th><th>Статус</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={8}><div className="empty">Нет данных</div></td></tr>
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
