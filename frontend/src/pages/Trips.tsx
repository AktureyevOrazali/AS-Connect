export function TripsPage() {
  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Командировочные документы</h2>
          <p>Создание командировки, сотрудники, статьи расходов и подписи согласующих лиц</p>
        </div>
        <button type="button" className="btn btn-primary create-actions">＋ Создать командировочное</button>
      </div>
      <div className="notice" style={{ marginBottom: '15px' }}>
        В карточке командировки указываются место назначения, цель, период, сотрудники и суммы по каждой статье. При просмотре отображается полная расшифровка и маршрут подписей.
      </div>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Номер, цель, место назначения" />
          <select><option value="">Все филиалы</option></select>
          <select><option value="">Все статусы</option></select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>№</th><th>Филиал</th><th>Место назначения</th><th>Цель</th><th>Период</th><th>Сотрудников</th><th>Сумма</th><th>Статус</th><th>Действия</th></tr>
            </thead>
            <tbody>
              <tr><td colSpan={9}><div className="empty">Нет командировок</div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
